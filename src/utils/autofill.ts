import type {
  ActivoItem,
  AutofillTemplate,
  BudgetGroup,
  DataModuleKey,
  ObjetivoItem,
  PasivoItem,
  PatrimonioItem,
  PresupuestoItem,
  TradingItem,
} from '../types/finance';
import { evaluateBudgetStatus } from './calculations';

export const ID_PREFIX: Record<DataModuleKey, string> = {
  presupuestos: 'pre',
  activos: 'act',
  pasivos: 'pas',
  patrimonios: 'pat',
  trading: 'trd',
  objetivos: 'obj',
};

export function createUid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function todayISO(): string {
  return new Date().toISOString().split('T')[0];
}

export function currentMonthISO(): string {
  return todayISO().slice(0, 7);
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
const money = (a: number, b: number) =>
  Math.round(rnd(Math.min(a, b), Math.max(a, b)) * 100) / 100;
const addDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString().split('T')[0];

function dateIn(d1: string, d2: string): string {
  const a = new Date(d1).getTime();
  const b = new Date(d2).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return todayISO();
  return new Date(rnd(Math.min(a, b), Math.max(a, b))).toISOString().split('T')[0];
}

export const DEFAULT_TEMPLATES: AutofillTemplate[] = [
  {
    id: 'default-conservative',
    name: 'Estrategia Conservadora',
    ruleAssetMin: 1500,
    ruleAssetMax: 3500,
    ruleLiabilityMin: 200,
    ruleLiabilityMax: 800,
    ruleTradingAssets: 'BTC, AAPL, Oro Físico',
    ruleIncomeConcepts: 'Sueldo Fijo, Dividendos ETFs, Consultorías IT',
    ruleBudgetCategories: 'Vivienda, Alimentación, Transporte, Fondo de Ahorro',
  },
  {
    id: 'default-aggressive',
    name: 'Trading Agresivo',
    ruleAssetMin: 3000,
    ruleAssetMax: 7000,
    ruleLiabilityMin: 1000,
    ruleLiabilityMax: 4000,
    ruleTradingAssets: 'BTC, SOL, NVDA, TSLA',
    ruleIncomeConcepts: 'Ventas, Trading Diario, Staking',
    ruleBudgetCategories: 'Operaciones, Datos de Mercado, Reserva Fiscal, Estilo de Vida',
  },
];

export function generateModuleRecords(
  moduleKey: DataModuleKey,
  template: AutofillTemplate,
  startDate: string,
  endDate: string
): Array<PresupuestoItem | ActivoItem | PasivoItem | PatrimonioItem | TradingItem | ObjetivoItem> {
  const count = 2 + Math.floor(Math.random() * 2);
  const parseList = (s: string | undefined, fallback: string) => {
    const arr = String(s || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    return arr.length ? arr : [fallback];
  };
  const note = `Generado con "${template.name}"`;
  const blank = { attachmentData: '', attachmentName: '' };

  if (moduleKey === 'presupuestos') {
    const categories = parseList(
      template.ruleBudgetCategories,
      'Alimentación'
    );
    const groups: BudgetGroup[] = ['Necesidades', 'Deseos', 'Ahorro e Inversión'];
    const out: PresupuestoItem[] = [];
    for (let i = 0; i < count; i++) {
      const f = dateIn(startDate, endDate);
      const assigned = Math.round(money(template.ruleLiabilityMin || 200, template.ruleLiabilityMax || 900));
      const spent = Math.round(assigned * rnd(0.25, 1.05));
      const { estado } = evaluateBudgetStatus(assigned, spent);
      out.push({
        id: createUid('pre'),
        fecha: f,
        hora: '09:00',
        categoria: categories[i % categories.length],
        grupo: groups[i % groups.length],
        mes: f.slice(0, 7) || currentMonthISO(),
        montoAsignado: assigned,
        montoGastado: spent,
        frecuencia: 'Mensual',
        estado,
        notas: note,
        ...blank,
      });
    }
    return out;
  }

  if (moduleKey === 'activos') {
    const concepts = parseList(template.ruleIncomeConcepts, 'Ingreso');
    const out: ActivoItem[] = [];
    for (let i = 0; i < count; i++) {
      const f = dateIn(startDate, endDate);
      out.push({
        id: createUid('act'),
        fecha: f,
        hora: '09:00',
        concepto: pick(concepts),
        categoria: 'Autogenerado',
        monto: money(template.ruleAssetMin, template.ruleAssetMax),
        metodoPago: 'Transferencia',
        fechaGeneracion: f,
        fechaPagoRecibido: f,
        estado: 'Pagado',
        notas: note,
        ...blank,
      });
    }
    return out;
  }

  if (moduleKey === 'pasivos') {
    const out: PasivoItem[] = [];
    for (let i = 0; i < count - 1; i++) {
      const f = dateIn(startDate, endDate);
      const tot = money(template.ruleLiabilityMin, template.ruleLiabilityMax);
      out.push({
        id: createUid('pas'),
        fecha: f,
        hora: '10:00',
        acreedor: pick(['Tarjeta de crédito', 'Préstamo personal', 'Crédito vehicular']),
        montoTotal: tot,
        montoRestante: Math.round(tot * rnd(0.4, 0.95) * 100) / 100,
        fechaIngreso: f,
        fechaLimite: addDays(180),
        tasaInteres: Math.round(rnd(3, 18) * 10) / 10,
        estado: 'Activo',
        notas: note,
        ...blank,
      });
    }
    return out;
  }

  if (moduleKey === 'patrimonios') {
    const out: PatrimonioItem[] = [];
    for (let i = 0; i < count - 1; i++) {
      const f = dateIn(startDate, endDate);
      const adq = Math.round(money(template.ruleAssetMin, template.ruleAssetMax) * 10);
      out.push({
        id: createUid('pat'),
        fecha: f,
        tipoBien: pick(['Inmueble', 'Vehículo', 'Equipo de trabajo']),
        valorAdquisicion: adq,
        valorActual: Math.round(adq * rnd(0.9, 1.25)),
        fechaAdquisicion: f,
        notas: note,
        ...blank,
      });
    }
    return out;
  }

  if (moduleKey === 'trading') {
    return parseList(template.ruleTradingAssets, 'BTC')
      .slice(0, 4)
      .map((a) => {
        const f = dateIn(startDate, endDate);
        const inv = money(template.ruleAssetMin, template.ruleAssetMax);
        const saldo = Math.round(inv * rnd(0.7, 1.5) * 100) / 100;
        return {
          id: createUid('trd'),
          fecha: f,
          hora: '10:00',
          activo: a,
          montoInvertido: inv,
          saldoActual: saldo,
          rendimiento: inv > 0 ? Math.round(((saldo - inv) / inv) * 10000) / 100 : 0,
          proximoMovimientoPlanificado: pick(['Hold', 'Comprar más', 'Tomar ganancias']),
          fechaMovimiento: addDays(30),
          nivelRiesgo: pick(['Bajo', 'Medio', 'Alto']),
          ...blank,
        };
      });
  }

  const meta = money(template.ruleAssetMin * 5, template.ruleAssetMax * 5);
  return [
    {
      id: createUid('obj'),
      fecha: dateIn(startDate, endDate),
      nombreObjetivo: pick([
        'Fondo de viaje',
        'Cambio de equipo',
        'Entrada de vivienda',
        'Curso de especialización',
      ]),
      montoMeta: meta,
      montoActual: Math.round(meta * rnd(0.1, 0.6)),
      fechaLimite: addDays(365),
      aportacionMensualPlanificada: Math.round(
        money(template.ruleAssetMin, template.ruleAssetMax) / 10
      ),
      prioridad: pick(['Alta', 'Media', 'Baja']),
      estado: 'En Progreso',
      ...blank,
    },
  ];
}
