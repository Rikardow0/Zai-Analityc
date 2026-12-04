import type { AppData, BudgetGroup, PresupuestoItem } from '../types/finance';

export function formatCurrency(amount: number, currencySymbol = '$'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const fixed = Math.abs(safe).toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const formatted = `${grouped},${decPart}`;
  return safe < 0 ? `-${currencySymbol}${formatted}` : `${currencySymbol}${formatted}`;
}

export function calculateDaysElapsed(startDateStr: string, referenceDate: Date = new Date()): number {
  if (!startDateStr) return 0;
  const start = new Date(`${startDateStr}T00:00:00`);
  if (Number.isNaN(start.getTime())) return 0;
  const diffMs = Math.abs(referenceDate.getTime() - start.getTime());
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export function calculateDaysRemaining(endDateStr: string, referenceDate: Date = new Date()): number {
  if (!endDateStr) return 0;
  const end = new Date(`${endDateStr}T23:59:59`);
  if (Number.isNaN(end.getTime())) return 0;
  return Math.ceil((end.getTime() - referenceDate.getTime()) / (1000 * 60 * 60 * 24));
}

export function calculateROI(invested: number, current: number): number | null {
  if (!invested || invested === 0) return null;
  return ((current - invested) / invested) * 100;
}

export function calculateAccruedInterest(
  principal: number,
  annualRatePct: number,
  startDateStr: string,
  referenceDate: Date = new Date()
): number {
  const days = calculateDaysElapsed(startDateStr, referenceDate);
  if (days <= 0 || !annualRatePct || annualRatePct <= 0 || principal <= 0) return 0;
  const dailyRate = annualRatePct / 100 / 365;
  return principal * (Math.pow(1 + dailyRate, days) - 1);
}

export function calculateAppreciationDepreciation(
  adqVal: number,
  curVal: number
): { diff: number; pct: number } {
  const safeAdq = adqVal || 0;
  const safeCur = curVal || 0;
  const diff = safeCur - safeAdq;
  const pct = safeAdq > 0 ? (diff / safeAdq) * 100 : 0;
  return { diff, pct };
}

export function evaluateBudgetStatus(
  assigned: number,
  spent: number
): {
  remaining: number;
  usagePct: number;
  estado: 'En Control' | 'Alerta' | 'Excedido';
} {
  const safeAssigned = Math.max(0, assigned || 0);
  const safeSpent = Math.max(0, spent || 0);
  const remaining = safeAssigned - safeSpent;
  const usagePct = safeAssigned > 0 ? (safeSpent / safeAssigned) * 100 : safeSpent > 0 ? 100 : 0;

  let estado: 'En Control' | 'Alerta' | 'Excedido' = 'En Control';
  if (usagePct > 100) estado = 'Excedido';
  else if (usagePct >= 80) estado = 'Alerta';

  return { remaining, usagePct, estado };
}

export interface DashboardSummary {
  totalActivos: number;
  totalDeudas: number;
  totalPatrimonios: number;
  totalTradingInvertido: number;
  totalTradingSaldo: number;
  tradingRoi: number | null;
  netWorth: number;
  totalPresupuestoAsignado: number;
  totalPresupuestoGastado: number;
  presupuestoDisponible: number;
  presupuestoUsoPct: number;
  tasaAhorroPct: number;
}

export function calculateDashboardSummary(data: AppData): DashboardSummary {
  const totalActivos = data.activos.reduce((acc, item) => acc + (Number(item.monto) || 0), 0);
  const totalDeudas = data.pasivos.reduce(
    (acc, item) => (item.estado !== 'Pagado' ? acc + (Number(item.montoRestante) || 0) : acc),
    0
  );
  const totalPatrimonios = data.patrimonios.reduce(
    (acc, item) => acc + (Number(item.valorActual) || 0),
    0
  );
  const totalTradingInvertido = data.trading.reduce(
    (acc, item) => acc + (Number(item.montoInvertido) || 0),
    0
  );
  const totalTradingSaldo = data.trading.reduce(
    (acc, item) => acc + (Number(item.saldoActual) || 0),
    0
  );
  const tradingRoi = calculateROI(totalTradingInvertido, totalTradingSaldo);
  const netWorth = totalActivos - totalDeudas + totalPatrimonios + totalTradingSaldo;

  const totalPresupuestoAsignado = data.presupuestos.reduce(
    (acc, item) => acc + (Number(item.montoAsignado) || 0),
    0
  );
  const totalPresupuestoGastado = data.presupuestos.reduce(
    (acc, item) => acc + (Number(item.montoGastado) || 0),
    0
  );
  const presupuestoDisponible = totalPresupuestoAsignado - totalPresupuestoGastado;
  const presupuestoUsoPct =
    totalPresupuestoAsignado > 0
      ? (totalPresupuestoGastado / totalPresupuestoAsignado) * 100
      : 0;

  const tasaAhorroPct =
    totalActivos > 0 ? ((totalActivos - totalPresupuestoGastado) / totalActivos) * 100 : 0;

  return {
    totalActivos,
    totalDeudas,
    totalPatrimonios,
    totalTradingInvertido,
    totalTradingSaldo,
    tradingRoi,
    netWorth,
    totalPresupuestoAsignado,
    totalPresupuestoGastado,
    presupuestoDisponible,
    presupuestoUsoPct,
    tasaAhorroPct,
  };
}

export function summarizeBudgetsByGroup(
  items: PresupuestoItem[]
): Record<BudgetGroup, { assigned: number; spent: number }> {
  const summary: Record<BudgetGroup, { assigned: number; spent: number }> = {
    Necesidades: { assigned: 0, spent: 0 },
    Deseos: { assigned: 0, spent: 0 },
    'Ahorro e Inversión': { assigned: 0, spent: 0 },
  };
  for (const item of items) {
    const grp: BudgetGroup = summary[item.grupo] ? item.grupo : 'Necesidades';
    summary[grp].assigned += Number(item.montoAsignado) || 0;
    summary[grp].spent += Number(item.montoGastado) || 0;
  }
  return summary;
}

export interface CompoundResult {
  finalBalance: number;
  totalContributed: number;
  totalInterest: number;
  yearlySnapshots: Array<{ year: number; balance: number; contributed: number; interest: number }>;
}

export function calculateCompoundInterest(
  initialCapital: number,
  monthlyContribution: number,
  annualRatePct: number,
  years: number
): CompoundResult {
  const safeInitial = Math.max(0, initialCapital || 0);
  const safeMonthly = Math.max(0, monthlyContribution || 0);
  const safeYears = Math.max(1, Math.min(60, Math.round(years || 1)));
  const monthlyRate = Math.max(0, annualRatePct || 0) / 100 / 12;

  let balance = safeInitial;
  let contributed = safeInitial;
  const yearlySnapshots: CompoundResult['yearlySnapshots'] = [];

  for (let year = 1; year <= safeYears; year++) {
    for (let m = 0; m < 12; m++) {
      balance = balance * (1 + monthlyRate) + safeMonthly;
      contributed += safeMonthly;
    }
    yearlySnapshots.push({
      year,
      balance: Math.round(balance * 100) / 100,
      contributed: Math.round(contributed * 100) / 100,
      interest: Math.round((balance - contributed) * 100) / 100,
    });
  }

  return {
    finalBalance: Math.round(balance * 100) / 100,
    totalContributed: Math.round(contributed * 100) / 100,
    totalInterest: Math.round((balance - contributed) * 100) / 100,
    yearlySnapshots,
  };
}

export interface LoanResult {
  monthlyPayment: number;
  totalPaid: number;
  totalInterest: number;
  schedule: Array<{
    month: number;
    payment: number;
    principal: number;
    interest: number;
    balance: number;
  }>;
}

export function calculateLoanAmortization(
  principal: number,
  annualRatePct: number,
  months: number
): LoanResult {
  const safePrincipal = Math.max(0, principal || 0);
  const safeMonths = Math.max(1, Math.min(480, Math.round(months || 1)));
  const r = Math.max(0, annualRatePct || 0) / 100 / 12;

  const monthlyPayment =
    r === 0
      ? safePrincipal / safeMonths
      : (safePrincipal * (r * Math.pow(1 + r, safeMonths))) / (Math.pow(1 + r, safeMonths) - 1);

  let balance = safePrincipal;
  const schedule: LoanResult['schedule'] = [];

  for (let month = 1; month <= safeMonths; month++) {
    const interest = balance * r;
    const principalPaid = Math.min(balance, monthlyPayment - interest);
    balance = Math.max(0, balance - principalPaid);
    if (month <= 12 || month === safeMonths) {
      schedule.push({
        month,
        payment: Math.round(monthlyPayment * 100) / 100,
        principal: Math.round(principalPaid * 100) / 100,
        interest: Math.round(interest * 100) / 100,
        balance: Math.round(balance * 100) / 100,
      });
    }
  }

  const totalPaid = monthlyPayment * safeMonths;
  return {
    monthlyPayment: Math.round(monthlyPayment * 100) / 100,
    totalPaid: Math.round(totalPaid * 100) / 100,
    totalInterest: Math.round((totalPaid - safePrincipal) * 100) / 100,
    schedule,
  };
}

export function calculateInflationImpact(
  currentAmount: number,
  annualInflationPct: number,
  years: number
): {
  futureEquivalentCost: number;
  realPurchasingPower: number;
  purchasingPowerLossPct: number;
} {
  const safeAmount = Math.max(0, currentAmount || 0);
  const safeInflation = Math.max(0, annualInflationPct || 0) / 100;
  const safeYears = Math.max(1, Math.min(60, Math.round(years || 1)));

  const factor = Math.pow(1 + safeInflation, safeYears);
  const futureEquivalentCost = Math.round(safeAmount * factor * 100) / 100;
  const realPurchasingPower = Math.round((safeAmount / factor) * 100) / 100;
  const purchasingPowerLossPct =
    safeAmount > 0 ? Math.round(((safeAmount - realPurchasingPower) / safeAmount) * 10000) / 100 : 0;

  return {
    futureEquivalentCost,
    realPurchasingPower,
    purchasingPowerLossPct,
  };
}

export function calculateRule503020(monthlyIncome: number): {
  necesidades: number;
  deseos: number;
  ahorroInversion: number;
} {
  const safeIncome = Math.max(0, monthlyIncome || 0);
  return {
    necesidades: Math.round(safeIncome * 0.5 * 100) / 100,
    deseos: Math.round(safeIncome * 0.3 * 100) / 100,
    ahorroInversion: Math.round(safeIncome * 0.2 * 100) / 100,
  };
}
