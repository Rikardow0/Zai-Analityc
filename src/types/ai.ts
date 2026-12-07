import type { BudgetGroup, DataModuleKey } from './finance';

export interface ParsedReceiptLineItem {
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  categoriaSugerida: string;
  grupoSugerido: BudgetGroup;
}

export interface ParsedReceiptCategoryExpense {
  id: string;
  categoria: string;
  grupo: BudgetGroup;
  monto: number;
  matchedBudgetId: string;
  descripcion: string;
  itemsIncluidos: string[];
  selected: boolean;
}

export interface ParsedReceiptResult {
  comercio: string;
  fecha: string;
  moneda: string;
  subtotal: number;
  impuestos: number;
  total: number;
  metodoPago: string;
  resumen: string;
  consejoAhorro: string;
  items: ParsedReceiptLineItem[];
  gastosPorCategoria: ParsedReceiptCategoryExpense[];
}

export interface InvestmentMilestone {
  fase: string;
  mesObjetivo: number;
  meta: string;
  entregable: string;
}

export interface InvestmentPlanBudgetDraft {
  draftId: string;
  categoria: string;
  grupo: BudgetGroup;
  montoAsignado: number;
  frecuencia: 'Mensual' | 'Quincenal' | 'Anual';
  notas: string;
  selected: boolean;
}

export interface InvestmentPlanTradingDraft {
  draftId: string;
  activo: string;
  montoInvertido: number;
  proximoMovimientoPlanificado: string;
  nivelRiesgo: 'Bajo' | 'Medio' | 'Alto';
  notas: string;
  selected: boolean;
}

export interface InvestmentPlanGoalDraft {
  draftId: string;
  nombreObjetivo: string;
  montoMeta: number;
  montoActual: number;
  aportacionMensualPlanificada: number;
  mesesPlazo: number;
  prioridad: 'Alta' | 'Media' | 'Baja';
  notas: string;
  selected: boolean;
}

export interface InvestmentPlanAssetDraft {
  draftId: string;
  tipoBien: string;
  valorAdquisicion: number;
  valorActual: number;
  notas: string;
  selected: boolean;
}

export interface InvestmentPlanIncomeDraft {
  draftId: string;
  concepto: string;
  categoria: string;
  monto: number;
  metodoPago: string;
  notas: string;
  selected: boolean;
}

export interface StructuredInvestmentPlan {
  nombreProyecto: string;
  resumenEjecutivo: string;
  estrategia: string;
  retornoAnualEstimadoPct: number;
  capitalInicialTotal: number;
  aporteMensualSugerido: number;
  riesgosClave: string[];
  hitos: InvestmentMilestone[];
  presupuestos: InvestmentPlanBudgetDraft[];
  trading: InvestmentPlanTradingDraft[];
  objetivos: InvestmentPlanGoalDraft[];
  patrimonios: InvestmentPlanAssetDraft[];
  activos: InvestmentPlanIncomeDraft[];
}

export interface InvestmentPlanRequest {
  projectIdea: string;
  initialCapital: number;
  monthlyContribution: number;
  horizonMonths: number;
  riskTolerance: 'Bajo' | 'Medio' | 'Alto';
  currencyCode: string;
  existingSummary?: {
    ingresosMensuales: number;
    deudasActivas: number;
    patrimonioNeto: number;
  };
}

export interface ReceiptApplyPlan {
  budgetUpdates: Array<{
    budgetId: string;
    addedAmount: number;
    nextSpent: number;
    nextStatus: 'En Control' | 'Alerta' | 'Excedido';
  }>;
  newBudgets: Array<{
    module: DataModuleKey;
    item: import('./finance').PresupuestoItem;
  }>;
  totalApplied: number;
}
