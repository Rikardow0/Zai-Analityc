import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

const ALLOWED_RECEIPT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/pdf',
]);

const MAX_BASE64_LENGTH = 11 * 1024 * 1024; // ~8.2 MB binary file
const MAX_RECEIPT_TEXT_LENGTH = 15000;
const MAX_PROJECT_IDEA_LENGTH = 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  let lastError: unknown;
  while (attempt <= maxRetries) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('ETIMEDOUT') ||
        msg.includes('ECONNRESET');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
      attempt += 1;
    }
  }
  throw lastError;
}

function classifyGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const upper = raw.toUpperCase();
  if (upper.includes('API_KEY_INVALID') || upper.includes('PERMISSION_DENIED') || upper.includes('403')) {
    return {
      status: 403,
      message:
        'La clave de Gemini no es válida o no tiene permisos. Verifica tu clave en Settings > Secrets.',
    };
  }
  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
    return {
      status: 429,
      message:
        'Se alcanzó temporalmente el límite de solicitudes de IA. Espera unos segundos o revisa tu clave en Settings > Secrets.',
    };
  }
  if (upper.includes('503') || upper.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message:
        'El servicio de IA presenta alta demanda temporal. Espera unos segundos e intenta nuevamente.',
    };
  }
  if (upper.includes('NOT_FOUND') || upper.includes('404')) {
    return {
      status: 502,
      message: 'El modelo de IA configurado no respondió correctamente. Intenta nuevamente.',
    };
  }
  return {
    status: 500,
    message: 'No se pudo completar el análisis con IA. Intenta nuevamente en unos segundos.',
  };
}

async function generateStructuredJson(
  ai: GoogleGenAI,
  params: {
    contents: unknown;
    systemInstruction: string;
    responseSchema: Record<string, unknown>;
    fastThinking?: boolean;
  }
): Promise<string> {
  try {
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: PRIMARY_MODEL,
        contents: params.contents as Parameters<typeof ai.models.generateContent>[0]['contents'],
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
          ...(params.fastThinking
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      })
    );
    return (response.text ?? '').trim();
  } catch (primaryErr) {
    const msg = (primaryErr instanceof Error ? primaryErr.message : String(primaryErr)).toUpperCase();
    const shouldFallback =
      msg.includes('503') ||
      msg.includes('UNAVAILABLE') ||
      msg.includes('429') ||
      msg.includes('RESOURCE_EXHAUSTED');
    if (!shouldFallback) throw primaryErr;

    const fallbackResponse = await withRetry(
      () =>
        ai.models.generateContent({
          model: FALLBACK_MODEL,
          contents: params.contents as Parameters<typeof ai.models.generateContent>[0]['contents'],
          config: {
            systemInstruction: params.systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: params.responseSchema,
          },
        }),
      1
    );
    return (fallbackResponse.text ?? '').trim();
  }
}

function stripDataUrlPrefix(input: string): string {
  const idx = input.indexOf(',');
  if (input.startsWith('data:') && idx !== -1) {
    return input.slice(idx + 1).trim();
  }
  return input.trim();
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizePositiveNumber(value: unknown, maxVal = 1_000_000_000): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.round(n * 100) / 100, maxVal);
}

const RECEIPT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    comercio: { type: Type.STRING, description: 'Nombre del supermercado, tienda o comercio.' },
    fecha: {
      type: Type.STRING,
      description: 'Fecha de la compra en formato YYYY-MM-DD. Si no aparece, usa la fecha de hoy.',
    },
    moneda: { type: Type.STRING, description: 'Código ISO de moneda (ej. USD, EUR, MXN, COP).' },
    subtotal: { type: Type.NUMBER, description: 'Subtotal antes de impuestos.' },
    impuestos: { type: Type.NUMBER, description: 'Total de impuestos o IVA.' },
    total: { type: Type.NUMBER, description: 'Monto total pagado en la factura.' },
    metodoPago: { type: Type.STRING, description: 'Método de pago detectado o "Efectivo/Tarjeta".' },
    resumen: { type: Type.STRING, description: 'Resumen breve en español de la compra.' },
    consejoAhorro: {
      type: Type.STRING,
      description: 'Una recomendación práctica y concreta en español para optimizar futuras compras.',
    },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          nombre: { type: Type.STRING },
          cantidad: { type: Type.NUMBER },
          precioUnitario: { type: Type.NUMBER },
          subtotal: { type: Type.NUMBER },
          categoriaSugerida: { type: Type.STRING },
          grupoSugerido: {
            type: Type.STRING,
            description: 'Exactamente uno de: Necesidades, Deseos, Ahorro e Inversión',
          },
        },
        required: ['nombre', 'cantidad', 'precioUnitario', 'subtotal', 'categoriaSugerida', 'grupoSugerido'],
      },
    },
    gastosPorCategoria: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          categoria: { type: Type.STRING },
          grupo: {
            type: Type.STRING,
            description: 'Exactamente uno de: Necesidades, Deseos, Ahorro e Inversión',
          },
          monto: { type: Type.NUMBER },
          matchedBudgetId: {
            type: Type.STRING,
            description: 'ID exacto del presupuesto existente si coincide claramente, o cadena vacía.',
          },
          descripcion: { type: Type.STRING },
          itemsIncluidos: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['categoria', 'grupo', 'monto', 'matchedBudgetId', 'descripcion', 'itemsIncluidos'],
      },
    },
  },
  required: [
    'comercio',
    'fecha',
    'moneda',
    'subtotal',
    'impuestos',
    'total',
    'metodoPago',
    'resumen',
    'consejoAhorro',
    'items',
    'gastosPorCategoria',
  ],
};

const INVESTMENT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    nombreProyecto: { type: Type.STRING },
    resumenEjecutivo: { type: Type.STRING },
    estrategia: { type: Type.STRING },
    retornoAnualEstimadoPct: { type: Type.NUMBER },
    capitalInicialTotal: { type: Type.NUMBER },
    aporteMensualSugerido: { type: Type.NUMBER },
    riesgosClave: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    hitos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          fase: { type: Type.STRING },
          mesObjetivo: { type: Type.INTEGER },
          meta: { type: Type.STRING },
          entregable: { type: Type.STRING },
        },
        required: ['fase', 'mesObjetivo', 'meta', 'entregable'],
      },
    },
    presupuestos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          categoria: { type: Type.STRING },
          grupo: {
            type: Type.STRING,
            description: 'Exactamente uno de: Necesidades, Deseos, Ahorro e Inversión',
          },
          montoAsignado: { type: Type.NUMBER },
          frecuencia: { type: Type.STRING, description: 'Mensual, Quincenal o Anual' },
          notas: { type: Type.STRING },
        },
        required: ['categoria', 'grupo', 'montoAsignado', 'frecuencia', 'notas'],
      },
    },
    trading: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          activo: { type: Type.STRING },
          montoInvertido: { type: Type.NUMBER },
          proximoMovimientoPlanificado: { type: Type.STRING },
          nivelRiesgo: { type: Type.STRING, description: 'Bajo, Medio o Alto' },
          notas: { type: Type.STRING },
        },
        required: ['activo', 'montoInvertido', 'proximoMovimientoPlanificado', 'nivelRiesgo', 'notas'],
      },
    },
    objetivos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          nombreObjetivo: { type: Type.STRING },
          montoMeta: { type: Type.NUMBER },
          montoActual: { type: Type.NUMBER },
          aportacionMensualPlanificada: { type: Type.NUMBER },
          mesesPlazo: { type: Type.INTEGER },
          prioridad: { type: Type.STRING, description: 'Alta, Media o Baja' },
          notas: { type: Type.STRING },
        },
        required: [
          'nombreObjetivo',
          'montoMeta',
          'montoActual',
          'aportacionMensualPlanificada',
          'mesesPlazo',
          'prioridad',
          'notas',
        ],
      },
    },
    patrimonios: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          tipoBien: { type: Type.STRING },
          valorAdquisicion: { type: Type.NUMBER },
          valorActual: { type: Type.NUMBER },
          notas: { type: Type.STRING },
        },
        required: ['tipoBien', 'valorAdquisicion', 'valorActual', 'notas'],
      },
    },
    activos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          concepto: { type: Type.STRING },
          categoria: { type: Type.STRING },
          monto: { type: Type.NUMBER },
          metodoPago: { type: Type.STRING },
          notas: { type: Type.STRING },
        },
        required: ['concepto', 'categoria', 'monto', 'metodoPago', 'notas'],
      },
    },
  },
  required: [
    'nombreProyecto',
    'resumenEjecutivo',
    'estrategia',
    'retornoAnualEstimadoPct',
    'capitalInicialTotal',
    'aporteMensualSugerido',
    'riesgosClave',
    'hitos',
    'presupuestos',
    'trading',
    'objetivos',
    'patrimonios',
    'activos',
  ],
};

function createApiRouter(): express.Router {
  const router = express.Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(getGeminiClient()),
    });
  });

  router.post('/ai/parse-receipt', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'El asistente de IA requiere configurar GEMINI_API_KEY en Settings > Secrets del proyecto.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawBase64 = typeof body.imageBase64 === 'string' ? stripDataUrlPrefix(body.imageBase64) : '';
    const mimeType = sanitizeString(body.mimeType, 60).toLowerCase();
    const receiptText = sanitizeString(body.receiptText, MAX_RECEIPT_TEXT_LENGTH);
    const currencyCode = sanitizeString(body.currencyCode, 8) || 'USD';
    const existingBudgets = Array.isArray(body.existingBudgets)
      ? body.existingBudgets.slice(0, 30).map((b: Record<string, unknown>) => ({
          id: sanitizeString(b?.id, 80),
          categoria: sanitizeString(b?.categoria, 80),
          grupo: sanitizeString(b?.grupo, 40),
          montoAsignado: sanitizePositiveNumber(b?.montoAsignado),
          montoGastado: sanitizePositiveNumber(b?.montoGastado),
        }))
      : [];

    const hasImage = rawBase64.length > 0;
    const hasText = receiptText.length > 0;

    if (!hasImage && !hasText) {
      res.status(400).json({
        error: 'Sube una imagen/PDF de tu factura o pega el texto del recibo para analizarlo.',
      });
      return;
    }

    if (hasImage) {
      if (!ALLOWED_RECEIPT_MIME_TYPES.has(mimeType)) {
        res.status(400).json({
          error: 'Formato de archivo no compatible. Usa JPG, PNG, WEBP, HEIC o PDF.',
        });
        return;
      }
      if (rawBase64.length > MAX_BASE64_LENGTH) {
        res.status(413).json({
          error: 'El archivo de la factura es demasiado grande (máximo 8 MB).',
        });
        return;
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;

    const promptText = [
      'Eres un analista contable experto en finanzas personales para Zai Analytics.',
      `Fecha actual de referencia: ${today}. Moneda preferida del perfil: ${currencyCode}.`,
      'Analiza la factura o ticket de compras del mercado adjunto y extrae todos los artículos, cantidades, precios, impuestos y total con precisión.',
      'Agrupa los gastos en `gastosPorCategoria` usando categorías claras de presupuesto personal (por ejemplo: "Alimentación y Mercado", "Hogar y Limpieza", "Cuidado Personal", "Ocio y Antojos", "Mascotas").',
      'Cada grupo debe ser EXACTAMENTE uno de: "Necesidades", "Deseos" o "Ahorro e Inversión".',
      existingBudgets.length > 0
        ? `Presupuestos existentes en el perfil del usuario (si un gasto encaja claramente en uno, coloca su "id" exacto en matchedBudgetId; si no encaja, deja matchedBudgetId como ""): ${JSON.stringify(existingBudgets)}`
        : 'El usuario aún no tiene presupuestos previos; deja matchedBudgetId como "".',
      'La suma de `gastosPorCategoria` debe coincidir lo más exactamente posible con el `total` de la factura.',
      hasText ? `\nTexto del recibo proporcionado por el usuario:\n${receiptText}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
    if (hasImage) {
      parts.push({
        inlineData: {
          mimeType: normalizedMime,
          data: rawBase64,
        },
      });
    }
    parts.push({ text: promptText });

    try {
      const rawJson = await generateStructuredJson(ai, {
        contents: { parts },
        systemInstruction:
          'Responde siempre en español y devuelve únicamente JSON válido que cumpla estrictamente el esquema solicitado. No inventes artículos inexistentes.',
        responseSchema: RECEIPT_RESPONSE_SCHEMA,
        fastThinking: true,
      });

      if (!rawJson) {
        res.status(502).json({
          error: 'La IA no devolvió datos legibles para esta factura. Intenta con una foto más nítida.',
        });
        return;
      }

      const parsed = JSON.parse(rawJson);
      res.json({ ok: true, receipt: parsed });
    } catch (err) {
      console.error('Error in /api/ai/parse-receipt:', err);
      const { status, message } = classifyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  router.post('/ai/structure-investment', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'El asistente de IA requiere configurar GEMINI_API_KEY en Settings > Secrets del proyecto.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const projectIdea = sanitizeString(body.projectIdea, MAX_PROJECT_IDEA_LENGTH);
    const initialCapital = sanitizePositiveNumber(body.initialCapital);
    const monthlyContribution = sanitizePositiveNumber(body.monthlyContribution);
    const horizonMonths = Math.max(1, Math.min(360, Math.round(Number(body.horizonMonths) || 12)));
    const riskRaw = sanitizeString(body.riskTolerance, 16);
    const riskTolerance =
      riskRaw === 'Bajo' || riskRaw === 'Medio' || riskRaw === 'Alto' ? riskRaw : 'Medio';
    const currencyCode = sanitizeString(body.currencyCode, 8) || 'USD';
    const existingSummary =
      body.existingSummary && typeof body.existingSummary === 'object'
        ? (body.existingSummary as Record<string, unknown>)
        : null;

    if (projectIdea.length < 6) {
      res.status(400).json({
        error: 'Describe tu proyecto de inversión con al menos unas palabras clave.',
      });
      return;
    }

    if (initialCapital <= 0 && monthlyContribution <= 0) {
      res.status(400).json({
        error: 'Indica un capital inicial o un aporte mensual mayor a 0.',
      });
      return;
    }

    const contextLines = [
      'Eres un estratega financiero y estructurador de proyectos de inversión para Zai Analytics.',
      `Proyecto propuesto por el usuario: "${projectIdea}"`,
      `Capital inicial disponible: ${initialCapital} ${currencyCode}`,
      `Aporte mensual planificado: ${monthlyContribution} ${currencyCode}`,
      `Horizonte de seguimiento: ${horizonMonths} meses`,
      `Tolerancia al riesgo: ${riskTolerance}`,
    ];

    if (existingSummary) {
      contextLines.push(
        `Contexto actual del perfil del usuario: ingresos=${sanitizePositiveNumber(existingSummary.ingresosMensuales)} ${currencyCode}, deudas activas=${sanitizePositiveNumber(existingSummary.deudasActivas)} ${currencyCode}, patrimonio neto=${Number(existingSummary.patrimonioNeto) || 0} ${currencyCode}.`
      );
    }

    contextLines.push(
      'Estructura un plan realista, accionable y listo para rastrear dentro de Zai Analytics:',
      '- Crea entre 2 y 4 presupuestos mensuales/operativos o de aporte de capital en `presupuestos` (grupo exacto: "Necesidades", "Deseos" o "Ahorro e Inversión").',
      '- Crea entre 1 y 4 posiciones o tramos de inversión en `trading` (con montos que sumen coherentemente con el capital inicial; nivelRiesgo: "Bajo", "Medio" o "Alto").',
      '- Crea entre 2 y 4 metas cuantificables de avance en `objetivos` (prioridad: "Alta", "Media" o "Baja", mesesPlazo entre 1 y el horizonte).',
      '- Si el proyecto involucra bienes físicos, maquinaria, inventario base o propiedad, agrega 1 o 2 registros en `patrimonios`; si es puramente financiero, devuelve `patrimonios` vacío [].',
      '- Agrega 1 o 2 proyecciones conservadoras de ingresos esperados en `activos` (se cargarán como Pendientes para dar seguimiento real).',
      '- Incluye 3 a 5 hitos cronológicos concretos y 3 a 4 riesgos clave con mitigación breve.'
    );

    try {
      const rawJson = await generateStructuredJson(ai, {
        contents: contextLines.join('\n'),
        systemInstruction:
          'Eres un asesor de estructuración financiera prudente y cuantitativo. Responde siempre en español con cifras coherentes y realistas en JSON estricto según el esquema.',
        responseSchema: INVESTMENT_RESPONSE_SCHEMA,
        fastThinking: false,
      });

      if (!rawJson) {
        res.status(502).json({
          error: 'No se recibió una propuesta estructurada válida. Intenta detallar un poco más tu idea.',
        });
        return;
      }

      const parsed = JSON.parse(rawJson);
      res.json({ ok: true, plan: parsed });
    } catch (err) {
      console.error('Error in /api/ai/structure-investment:', err);
      const { status, message } = classifyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  return router;
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '12mb' }));

  app.use('/api', createApiRouter());

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zai Analytics server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
