import type { AppData, AutofillTemplate } from '../types/finance';
import { currentMonthISO, DEFAULT_TEMPLATES } from './autofill';

export const DATA_STORAGE_KEY = 'zai_analytics_data_v1';
export const TEMPLATES_STORAGE_KEY = 'zai_autofill_templates_v1';
export const ACTIVE_TEMPLATE_KEY = 'zai_active_template';
export const ACTIVE_TAB_KEY = 'zai_active_tab';
export const BANANA_NOTES_KEY = 'zai_banana_notes';

export function createSeedData(): AppData {
  const mes = currentMonthISO();
  return {
    presupuestos: [
      {
        id: 'pre-1',
        fecha: `${mes}-01`,
        hora: '08:00',
        categoria: 'Vivienda y Servicios',
        grupo: 'Necesidades',
        mes,
        montoAsignado: 1200,
        montoGastado: 1150,
        frecuencia: 'Mensual',
        estado: 'Alerta',
        notas: 'Alquiler, electricidad, agua e internet fibra.',
        attachmentData: '',
        attachmentName: '',
      },
      {
        id: 'pre-2',
        fecha: `${mes}-01`,
        hora: '08:15',
        categoria: 'Alimentación y Mercado',
        grupo: 'Necesidades',
        mes,
        montoAsignado: 650,
        montoGastado: 420,
        frecuencia: 'Mensual',
        estado: 'En Control',
        notas: 'Supermercado semanal y frescos.',
        attachmentData: '',
        attachmentName: '',
      },
      {
        id: 'pre-3',
        fecha: `${mes}-01`,
        hora: '08:30',
        categoria: 'Ocio y Restaurantes',
        grupo: 'Deseos',
        mes,
        montoAsignado: 350,
        montoGastado: 210,
        frecuencia: 'Mensual',
        estado: 'En Control',
        notas: 'Salidas, suscripciones y cultura.',
        attachmentData: '',
        attachmentName: '',
      },
      {
        id: 'pre-4',
        fecha: `${mes}-01`,
        hora: '09:00',
        categoria: 'Aporte a Inversión Mensual',
        grupo: 'Ahorro e Inversión',
        mes,
        montoAsignado: 800,
        montoGastado: 800,
        frecuencia: 'Mensual',
        estado: 'Alerta',
        notas: 'Compra periódica en ETFs y reserva de liquidez.',
        attachmentData: '',
        attachmentName: '',
      },
    ],
    activos: [
      {
        id: 'act-1',
        fecha: '2026-10-01',
        hora: '09:00',
        concepto: 'Analítica Zai',
        categoria: 'Consultoría',
        monto: 3500,
        metodoPago: 'Transferencia',
        fechaGeneracion: '2026-10-01',
        fechaPagoRecibido: '2026-10-05',
        estado: 'Pagado',
        notas: 'Soporte mensual.',
        attachmentData: '',
        attachmentName: '',
      },
      {
        id: 'act-2',
        fecha: '2026-11-01',
        hora: '14:30',
        concepto: 'Dividendos SPY',
        categoria: 'Inversión',
        monto: 450,
        metodoPago: 'Broker',
        fechaGeneracion: '2026-11-01',
        fechaPagoRecibido: '',
        estado: 'Pendiente',
        notas: 'Acreditamiento fin de mes.',
        attachmentData: '',
        attachmentName: '',
      },
    ],
    pasivos: [
      {
        id: 'pas-1',
        fecha: '2026-06-10',
        hora: '11:00',
        acreedor: 'Crédito Hipotecario',
        montoTotal: 120000,
        montoRestante: 114500,
        fechaIngreso: '2026-06-10',
        fechaLimite: '2026-12-12',
        tasaInteres: 4.5,
        estado: 'Activo',
        notas: 'Cuota mensual programada.',
        attachmentData: '',
        attachmentName: '',
      },
    ],
    patrimonios: [
      {
        id: 'pat-1',
        fecha: '2024-03-12',
        tipoBien: 'Apartamento Norte',
        valorAdquisicion: 90000,
        valorActual: 105000,
        fechaAdquisicion: '2024-03-12',
        notas: 'Valorización sector.',
        attachmentData: '',
        attachmentName: '',
      },
    ],
    trading: [
      {
        id: 'trd-1',
        fecha: '2026-01-15',
        hora: '10:00',
        activo: 'Bitcoin (BTC)',
        montoInvertido: 5000,
        saldoActual: 7200,
        rendimiento: 44,
        proximoMovimientoPlanificado: 'Hold',
        fechaMovimiento: '2026-12-15',
        nivelRiesgo: 'Alto',
        attachmentData: '',
        attachmentName: '',
      },
    ],
    objetivos: [
      {
        id: 'obj-1',
        fecha: '2026-07-01',
        nombreObjetivo: 'Fondo de Emergencia',
        montoMeta: 15000,
        montoActual: 4500,
        fechaLimite: '2027-12-31',
        aportacionMensualPlanificada: 500,
        prioridad: 'Alta',
        estado: 'En Progreso',
        attachmentData: '',
        attachmentName: '',
      },
    ],
  };
}

export function createEmptyData(): AppData {
  return {
    presupuestos: [],
    activos: [],
    pasivos: [],
    patrimonios: [],
    trading: [],
    objetivos: [],
  };
}

export function loadAppData(): AppData {
  try {
    const stored = localStorage.getItem(DATA_STORAGE_KEY);
    if (!stored) {
      const seed = createSeedData();
      localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(stored) as Partial<AppData>;
    const seed = createSeedData();
    return {
      presupuestos: Array.isArray(parsed.presupuestos) ? parsed.presupuestos : seed.presupuestos,
      activos: Array.isArray(parsed.activos) ? parsed.activos : [],
      pasivos: Array.isArray(parsed.pasivos) ? parsed.pasivos : [],
      patrimonios: Array.isArray(parsed.patrimonios) ? parsed.patrimonios : [],
      trading: Array.isArray(parsed.trading) ? parsed.trading : [],
      objetivos: Array.isArray(parsed.objetivos) ? parsed.objetivos : [],
    };
  } catch {
    return createSeedData();
  }
}

export function saveAppData(data: AppData): { ok: boolean; error?: string } {
  try {
    localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(data));
    return { ok: true };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'QuotaExceededError') {
      return {
        ok: false,
        error: 'Almacenamiento lleno. Exporta a Excel y libera espacio.',
      };
    }
    return { ok: false, error: 'Error al guardar cambios localmente.' };
  }
}

export function getStorageSizeFormatted(): string {
  try {
    const raw = localStorage.getItem(DATA_STORAGE_KEY) || '';
    const sizeInBytes = raw.length * 2;
    if (sizeInBytes > 1024 * 1024) {
      return `${(sizeInBytes / (1024 * 1024)).toFixed(2)} MB`;
    }
    return `${(sizeInBytes / 1024).toFixed(2)} KB`;
  } catch {
    return '0 KB';
  }
}

export function loadTemplates(): AutofillTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_STORAGE_KEY);
    if (!raw) return DEFAULT_TEMPLATES.map((t) => ({ ...t }));
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    return DEFAULT_TEMPLATES.map((t) => ({ ...t }));
  } catch {
    return DEFAULT_TEMPLATES.map((t) => ({ ...t }));
  }
}

export function saveTemplates(templates: AutofillTemplate[], activeId: string): void {
  try {
    localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(templates));
    localStorage.setItem(ACTIVE_TEMPLATE_KEY, activeId);
  } catch {
    // Ignore storage quota errors for templates
  }
}
