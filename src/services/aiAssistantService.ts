import type { PresupuestoItem } from '../types/finance';
import type {
  InvestmentPlanRequest,
  ParsedReceiptResult,
  StructuredInvestmentPlan,
} from '../types/ai';
import { normalizeInvestmentPlan, normalizeParsedReceipt } from '../utils/aiFinanceMapper';

async function postJson<T>(url: string, payload: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (response.status === 404 || response.status === 405) {
      throw new Error(
        'El asistente de IA requiere el servidor backend activo (disponible en la URL de la aplicación en AI Studio / Cloud Run, no en sitios estáticos como GitHub Pages).'
      );
    }
    throw new Error('No se recibió una respuesta válida del servidor de IA.');
  }

  const data = (await response.json()) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(data.error || 'Ocurrió un error al consultar el asistente de IA.');
  }
  return data;
}

export async function analyzeMarketReceipt(params: {
  imageBase64?: string;
  mimeType?: string;
  receiptText?: string;
  currencyCode: string;
  existingBudgets: PresupuestoItem[];
}): Promise<ParsedReceiptResult> {
  const result = await postJson<{ ok: boolean; receipt: Record<string, unknown> }>(
    '/api/ai/parse-receipt',
    {
      imageBase64: params.imageBase64 || '',
      mimeType: params.mimeType || '',
      receiptText: params.receiptText || '',
      currencyCode: params.currencyCode,
      existingBudgets: params.existingBudgets.map((b) => ({
        id: b.id,
        categoria: b.categoria,
        grupo: b.grupo,
        montoAsignado: b.montoAsignado,
        montoGastado: b.montoGastado,
      })),
    }
  );

  return normalizeParsedReceipt(result.receipt, params.existingBudgets, params.currencyCode);
}

export async function structureInvestmentProject(
  request: InvestmentPlanRequest
): Promise<StructuredInvestmentPlan> {
  const result = await postJson<{ ok: boolean; plan: Record<string, unknown> }>(
    '/api/ai/structure-investment',
    request
  );

  return normalizeInvestmentPlan(result.plan, {
    initialCapital: request.initialCapital,
    monthlyContribution: request.monthlyContribution,
    horizonMonths: request.horizonMonths,
  });
}
