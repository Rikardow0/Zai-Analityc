export type DataModuleKey =
  | 'presupuestos'
  | 'activos'
  | 'pasivos'
  | 'patrimonios'
  | 'trading'
  | 'objetivos';

export type TabId =
  | 'dashboard'
  | 'asistente'
  | 'presupuestos'
  | 'activos'
  | 'pasivos'
  | 'patrimonios'
  | 'trading'
  | 'objetivos'
  | 'economia'
  | 'autorellenado'
  | 'notificaciones';

export interface BaseRecord {
  id: string;
  fecha: string;
  hora?: string;
  notas?: string;
  attachmentData?: string;
  attachmentName?: string;
}

export type BudgetGroup = 'Necesidades' | 'Deseos' | 'Ahorro e Inversión';

export interface PresupuestoItem extends BaseRecord {
  categoria: string;
  grupo: BudgetGroup;
  mes: string; // YYYY-MM
  montoAsignado: number;
  montoGastado: number;
  frecuencia: 'Mensual' | 'Quincenal' | 'Anual';
  estado: 'En Control' | 'Alerta' | 'Excedido';
}

export interface ActivoItem extends BaseRecord {
  concepto: string;
  categoria: string;
  monto: number;
  metodoPago: string;
  fechaGeneracion: string;
  fechaPagoRecibido: string;
  estado: 'Pagado' | 'Pendiente';
}

export interface PasivoItem extends BaseRecord {
  acreedor: string;
  montoTotal: number;
  montoRestante: number;
  fechaIngreso: string;
  fechaLimite: string;
  fechaPresupuestadaPago?: string;
  fechaPagoReal?: string;
  tasaInteres: number;
  estado: 'Activo' | 'Pagado';
  _prevMontoRestante?: number;
}

export interface PatrimonioItem extends BaseRecord {
  tipoBien: string;
  valorAdquisicion: number;
  valorActual: number;
  fechaAdquisicion: string;
}

export interface TradingItem extends BaseRecord {
  activo: string;
  montoInvertido: number;
  saldoActual: number;
  rendimiento: number;
  proximoMovimientoPlanificado: string;
  fechaMovimiento: string;
  nivelRiesgo: 'Bajo' | 'Medio' | 'Alto';
}

export interface ObjetivoItem extends BaseRecord {
  nombreObjetivo: string;
  montoMeta: number;
  montoActual: number;
  fechaLimite: string;
  aportacionMensualPlanificada: number;
  prioridad: 'Alta' | 'Media' | 'Baja';
  estado: 'En Progreso' | 'Completado' | 'Pausado';
}

export interface AppData {
  presupuestos: PresupuestoItem[];
  activos: ActivoItem[];
  pasivos: PasivoItem[];
  patrimonios: PatrimonioItem[];
  trading: TradingItem[];
  objetivos: ObjetivoItem[];
}

export interface AutofillTemplate {
  id: string;
  name: string;
  ruleAssetMin: number;
  ruleAssetMax: number;
  ruleLiabilityMin: number;
  ruleLiabilityMax: number;
  ruleTradingAssets: string;
  ruleIncomeConcepts: string;
  ruleBudgetCategories?: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export type ProfileType = 'Personal' | 'Negocio' | 'Familia' | 'Inversiones';

export type CurrencyCode = 'USD' | 'EUR' | 'MXN' | 'COP' | 'ARS' | 'CLP' | 'PEN';

export type CurrencySymbol = '$' | '€' | 'S/';

export interface UserAccount {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  activeProfileId: string;
}

export interface FinancialProfile {
  id: string;
  ownerId: string;
  name: string;
  profileType: ProfileType;
  currencyCode: CurrencyCode;
  currencySymbol: CurrencySymbol;
  monthlyIncomeGoal: number;
  bananaNotes: string;
}

export interface FinancialRecordDoc {
  id: string;
  ownerId: string;
  profileId: string;
  module: DataModuleKey;
  fecha: string;
  hora: string;
  title: string;
  category: string;
  status: string;
  primaryAmount: number;
  secondaryAmount: number;
  rateOrPlan: number;
  metaLabel: string;
  plannedDate: string;
  actualDate: string;
  extraTag: string;
  notas: string;
  attachmentName: string;
}

export interface AutofillTemplateDoc {
  id: string;
  ownerId: string;
  profileId: string;
  name: string;
  ruleAssetMin: number;
  ruleAssetMax: number;
  ruleLiabilityMin: number;
  ruleLiabilityMax: number;
  ruleTradingAssets: string;
  ruleIncomeConcepts: string;
  ruleBudgetCategories: string;
}

