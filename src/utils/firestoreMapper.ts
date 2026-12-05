import type {
  ActivoItem,
  AppData,
  AutofillTemplate,
  AutofillTemplateDoc,
  BudgetGroup,
  CurrencyCode,
  CurrencySymbol,
  DataModuleKey,
  FinancialProfile,
  FinancialRecordDoc,
  ObjetivoItem,
  PasivoItem,
  PatrimonioItem,
  PresupuestoItem,
  ProfileType,
  TradingItem,
} from '../types/finance';

export const CURRENCY_OPTIONS: Array<{
  code: CurrencyCode;
  symbol: CurrencySymbol;
  label: string;
}> = [
  { code: 'USD', symbol: '$', label: 'USD ($) — Dólar estadounidense' },
  { code: 'EUR', symbol: '€', label: 'EUR (€) — Euro' },
  { code: 'MXN', symbol: '$', label: 'MXN ($) — Peso mexicano' },
  { code: 'COP', symbol: '$', label: 'COP ($) — Peso colombiano' },
  { code: 'ARS', symbol: '$', label: 'ARS ($) — Peso argentino' },
  { code: 'CLP', symbol: '$', label: 'CLP ($) — Peso chileno' },
  { code: 'PEN', symbol: 'S/', label: 'PEN (S/) — Sol peruano' },
];

export const PROFILE_TYPES: ProfileType[] = ['Personal', 'Negocio', 'Familia', 'Inversiones'];

export function resolveCurrencySymbol(code: CurrencyCode): CurrencySymbol {
  const found = CURRENCY_OPTIONS.find((c) => c.code === code);
  return found ? found.symbol : '$';
}

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (cleaned.length > 0) return cleaned;
  return `${fallbackPrefix}_${Date.now().toString(36)}`;
}

export function clampString(raw: unknown, maxLen: number, fallback = ''): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  const val = str.length > 0 ? str : fallback;
  return val.slice(0, maxLen);
}

export function safeNumber(raw: unknown, fallback = 0): number {
  const num = Number(raw);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : fallback;
}

export function sanitizeProfileInput(input: {
  id: string;
  ownerId: string;
  name: string;
  profileType: ProfileType;
  currencyCode: CurrencyCode;
  monthlyIncomeGoal: number;
  bananaNotes?: string;
}): FinancialProfile {
  const profileType: ProfileType = PROFILE_TYPES.includes(input.profileType)
    ? input.profileType
    : 'Personal';
  const currencyCode: CurrencyCode = CURRENCY_OPTIONS.some((c) => c.code === input.currencyCode)
    ? input.currencyCode
    : 'USD';

  return {
    id: sanitizeFirestoreId(input.id, 'prof'),
    ownerId: sanitizeFirestoreId(input.ownerId, 'usr'),
    name: clampString(input.name, 80, 'Mi Perfil'),
    profileType,
    currencyCode,
    currencySymbol: resolveCurrencySymbol(currencyCode),
    monthlyIncomeGoal: Math.max(0, safeNumber(input.monthlyIncomeGoal, 0)),
    bananaNotes: clampString(input.bananaNotes ?? '', 2000),
  };
}

export function sanitizeTemplateDoc(
  template: AutofillTemplate,
  ownerId: string,
  profileId: string
): AutofillTemplateDoc {
  return {
    id: sanitizeFirestoreId(template.id, 'tpl'),
    ownerId: sanitizeFirestoreId(ownerId, 'usr'),
    profileId: sanitizeFirestoreId(profileId, 'prof'),
    name: clampString(template.name, 80, 'Plantilla'),
    ruleAssetMin: safeNumber(template.ruleAssetMin, 500),
    ruleAssetMax: safeNumber(template.ruleAssetMax, 4500),
    ruleLiabilityMin: safeNumber(template.ruleLiabilityMin, 200),
    ruleLiabilityMax: safeNumber(template.ruleLiabilityMax, 3000),
    ruleTradingAssets: clampString(template.ruleTradingAssets, 300),
    ruleIncomeConcepts: clampString(template.ruleIncomeConcepts, 300),
    ruleBudgetCategories: clampString(template.ruleBudgetCategories ?? '', 300),
  };
}

export function templateDocToModel(doc: AutofillTemplateDoc): AutofillTemplate {
  return {
    id: doc.id,
    name: doc.name,
    ruleAssetMin: safeNumber(doc.ruleAssetMin, 500),
    ruleAssetMax: safeNumber(doc.ruleAssetMax, 4500),
    ruleLiabilityMin: safeNumber(doc.ruleLiabilityMin, 200),
    ruleLiabilityMax: safeNumber(doc.ruleLiabilityMax, 3000),
    ruleTradingAssets: doc.ruleTradingAssets || '',
    ruleIncomeConcepts: doc.ruleIncomeConcepts || '',
    ruleBudgetCategories: doc.ruleBudgetCategories || '',
  };
}

export type AnyFinanceRecord =
  | PresupuestoItem
  | ActivoItem
  | PasivoItem
  | PatrimonioItem
  | TradingItem
  | ObjetivoItem;

export function moduleRecordToFirestoreDoc(
  module: DataModuleKey,
  item: AnyFinanceRecord,
  ownerId: string,
  profileId: string
): FinancialRecordDoc {
  const base = {
    id: sanitizeFirestoreId(item.id, module.slice(0, 3)),
    ownerId: sanitizeFirestoreId(ownerId, 'usr'),
    profileId: sanitizeFirestoreId(profileId, 'prof'),
    module,
    fecha: clampString(item.fecha, 20),
    hora: clampString(item.hora ?? '', 10),
    notas: clampString(item.notas ?? '', 1000),
    attachmentName: clampString(item.attachmentName ?? '', 200),
  };

  if (module === 'presupuestos') {
    const p = item as PresupuestoItem;
    return {
      ...base,
      title: clampString(p.categoria, 140, 'Categoría'),
      category: clampString(p.grupo, 80, 'Necesidades'),
      status: clampString(p.estado, 40, 'En Control'),
      primaryAmount: safeNumber(p.montoAsignado, 0),
      secondaryAmount: safeNumber(p.montoGastado, 0),
      rateOrPlan: 0,
      metaLabel: clampString(p.mes, 120),
      plannedDate: '',
      actualDate: '',
      extraTag: clampString(p.frecuencia, 40, 'Mensual'),
    };
  }

  if (module === 'activos') {
    const a = item as ActivoItem;
    return {
      ...base,
      title: clampString(a.concepto, 140, 'Ingreso'),
      category: clampString(a.categoria, 80, 'General'),
      status: clampString(a.estado, 40, 'Pagado'),
      primaryAmount: safeNumber(a.monto, 0),
      secondaryAmount: 0,
      rateOrPlan: 0,
      metaLabel: clampString(a.metodoPago, 120, 'Transferencia'),
      plannedDate: clampString(a.fechaGeneracion, 20),
      actualDate: clampString(a.fechaPagoRecibido, 20),
      extraTag: '',
    };
  }

  if (module === 'pasivos') {
    const p = item as PasivoItem;
    return {
      ...base,
      title: clampString(p.acreedor, 140, 'Acreedor'),
      category: 'Pasivo',
      status: clampString(p.estado, 40, 'Activo'),
      primaryAmount: safeNumber(p.montoTotal, 0),
      secondaryAmount: safeNumber(p.montoRestante, 0),
      rateOrPlan: safeNumber(p.tasaInteres, 0),
      metaLabel: clampString(p.fechaIngreso, 120),
      plannedDate: clampString(p.fechaLimite, 20),
      actualDate: clampString(p.fechaPagoReal ?? '', 20),
      extraTag: clampString(
        p._prevMontoRestante !== undefined
          ? String(safeNumber(p._prevMontoRestante, 0))
          : p.fechaPresupuestadaPago ?? '',
        40
      ),
    };
  }

  if (module === 'patrimonios') {
    const p = item as PatrimonioItem;
    return {
      ...base,
      title: clampString(p.tipoBien, 140, 'Bien'),
      category: 'Patrimonio',
      status: 'Activo',
      primaryAmount: safeNumber(p.valorAdquisicion, 0),
      secondaryAmount: safeNumber(p.valorActual, 0),
      rateOrPlan: 0,
      metaLabel: '',
      plannedDate: clampString(p.fechaAdquisicion, 20),
      actualDate: '',
      extraTag: '',
    };
  }

  if (module === 'trading') {
    const t = item as TradingItem;
    return {
      ...base,
      title: clampString(t.activo, 140, 'Activo'),
      category: 'Trading',
      status: clampString(t.nivelRiesgo, 40, 'Medio'),
      primaryAmount: safeNumber(t.montoInvertido, 0),
      secondaryAmount: safeNumber(t.saldoActual, 0),
      rateOrPlan: safeNumber(t.rendimiento, 0),
      metaLabel: clampString(t.proximoMovimientoPlanificado, 120),
      plannedDate: clampString(t.fechaMovimiento, 20),
      actualDate: '',
      extraTag: '',
    };
  }

  const o = item as ObjetivoItem;
  return {
    ...base,
    title: clampString(o.nombreObjetivo, 140, 'Objetivo'),
    category: 'Objetivo',
    status: clampString(o.estado, 40, 'En Progreso'),
    primaryAmount: safeNumber(o.montoMeta, 0),
    secondaryAmount: safeNumber(o.montoActual, 0),
    rateOrPlan: safeNumber(o.aportacionMensualPlanificada, 0),
    metaLabel: '',
    plannedDate: clampString(o.fechaLimite, 20),
    actualDate: '',
    extraTag: clampString(o.prioridad, 40, 'Media'),
  };
}

const VALID_BUDGET_GROUPS: BudgetGroup[] = ['Necesidades', 'Deseos', 'Ahorro e Inversión'];

export function firestoreDocsToAppData(docs: FinancialRecordDoc[]): AppData {
  const result: AppData = {
    presupuestos: [],
    activos: [],
    pasivos: [],
    patrimonios: [],
    trading: [],
    objetivos: [],
  };

  for (const d of docs) {
    const common = {
      id: d.id,
      fecha: d.fecha || '',
      hora: d.hora || undefined,
      notas: d.notas || undefined,
      attachmentName: d.attachmentName || undefined,
      attachmentData: '',
    };

    switch (d.module) {
      case 'presupuestos': {
        const grupo: BudgetGroup = VALID_BUDGET_GROUPS.includes(d.category as BudgetGroup)
          ? (d.category as BudgetGroup)
          : 'Necesidades';
        const frecuencia: PresupuestoItem['frecuencia'] =
          d.extraTag === 'Quincenal' || d.extraTag === 'Anual' ? d.extraTag : 'Mensual';
        const estado: PresupuestoItem['estado'] =
          d.status === 'Alerta' || d.status === 'Excedido' ? d.status : 'En Control';
        result.presupuestos.push({
          ...common,
          categoria: d.title,
          grupo,
          mes: d.metaLabel || (d.fecha ? d.fecha.slice(0, 7) : ''),
          montoAsignado: safeNumber(d.primaryAmount, 0),
          montoGastado: safeNumber(d.secondaryAmount, 0),
          frecuencia,
          estado,
        });
        break;
      }
      case 'activos': {
        const estado: ActivoItem['estado'] = d.status === 'Pendiente' ? 'Pendiente' : 'Pagado';
        result.activos.push({
          ...common,
          concepto: d.title,
          categoria: d.category || 'General',
          monto: safeNumber(d.primaryAmount, 0),
          metodoPago: d.metaLabel || 'Transferencia',
          fechaGeneracion: d.plannedDate || d.fecha,
          fechaPagoRecibido: d.actualDate || '',
          estado,
        });
        break;
      }
      case 'pasivos': {
        const estado: PasivoItem['estado'] = d.status === 'Pagado' ? 'Pagado' : 'Activo';
        const prevNum =
          d.extraTag && /^\d+(\.\d+)?$/.test(d.extraTag) ? Number(d.extraTag) : undefined;
        const fechaPresupuestadaPago =
          d.extraTag && /^\d{4}-\d{2}-\d{2}/.test(d.extraTag) ? d.extraTag : '';
        result.pasivos.push({
          ...common,
          acreedor: d.title,
          montoTotal: safeNumber(d.primaryAmount, 0),
          montoRestante: safeNumber(d.secondaryAmount, 0),
          fechaIngreso: d.metaLabel || d.fecha,
          fechaLimite: d.plannedDate || '',
          fechaPresupuestadaPago,
          fechaPagoReal: d.actualDate || '',
          tasaInteres: safeNumber(d.rateOrPlan, 0),
          estado,
          _prevMontoRestante: prevNum,
        });
        break;
      }
      case 'patrimonios': {
        result.patrimonios.push({
          ...common,
          tipoBien: d.title,
          valorAdquisicion: safeNumber(d.primaryAmount, 0),
          valorActual: safeNumber(d.secondaryAmount, 0),
          fechaAdquisicion: d.plannedDate || d.fecha,
        });
        break;
      }
      case 'trading': {
        const nivelRiesgo: TradingItem['nivelRiesgo'] =
          d.status === 'Bajo' || d.status === 'Alto' ? d.status : 'Medio';
        result.trading.push({
          ...common,
          activo: d.title,
          montoInvertido: safeNumber(d.primaryAmount, 0),
          saldoActual: safeNumber(d.secondaryAmount, 0),
          rendimiento: safeNumber(d.rateOrPlan, 0),
          proximoMovimientoPlanificado: d.metaLabel || 'Hold',
          fechaMovimiento: d.plannedDate || '',
          nivelRiesgo,
        });
        break;
      }
      case 'objetivos': {
        const estado: ObjetivoItem['estado'] =
          d.status === 'Completado' || d.status === 'Pausado' ? d.status : 'En Progreso';
        const prioridad: ObjetivoItem['prioridad'] =
          d.extraTag === 'Alta' || d.extraTag === 'Baja' ? d.extraTag : 'Media';
        result.objetivos.push({
          ...common,
          nombreObjetivo: d.title,
          montoMeta: safeNumber(d.primaryAmount, 0),
          montoActual: safeNumber(d.secondaryAmount, 0),
          fechaLimite: d.plannedDate || '',
          aportacionMensualPlanificada: safeNumber(d.rateOrPlan, 0),
          prioridad,
          estado,
        });
        break;
      }
    }
  }

  return result;
}
