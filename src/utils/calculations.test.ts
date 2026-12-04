import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAccruedInterest,
  calculateAppreciationDepreciation,
  calculateCompoundInterest,
  calculateDashboardSummary,
  calculateDaysElapsed,
  calculateDaysRemaining,
  calculateInflationImpact,
  calculateLoanAmortization,
  calculateROI,
  calculateRule503020,
  evaluateBudgetStatus,
  summarizeBudgetsByGroup,
} from './calculations';
import { DEFAULT_TEMPLATES, generateModuleRecords } from './autofill';
import { mergeExcelRowsIntoAppData, serializeAppDataToRows } from './excel';
import { createEmptyData, createSeedData } from './storage';

test('ROI calculation handles profit, loss, and zero investment', () => {
  assert.equal(calculateROI(5000, 7200), 44);
  assert.equal(calculateROI(1000, 850), -15);
  assert.equal(calculateROI(0, 500), null);
});

test('Appreciation and depreciation computes delta and percentage', () => {
  const gain = calculateAppreciationDepreciation(90000, 105000);
  assert.equal(gain.diff, 15000);
  assert.equal(Number(gain.pct.toFixed(2)), 16.67);

  const loss = calculateAppreciationDepreciation(20000, 15000);
  assert.equal(loss.diff, -5000);
  assert.equal(loss.pct, -25);
});

test('Date helpers compute elapsed and remaining days deterministically', () => {
  const ref = new Date('2026-12-04T12:00:00Z');
  assert.equal(calculateDaysElapsed('2026-11-24', ref), 10);
  assert.ok(calculateDaysRemaining('2026-12-14', ref) >= 10);
  assert.ok(calculateDaysRemaining('2026-12-01', ref) < 0);
});

test('Accrued interest compounds daily over elapsed days', () => {
  const ref = new Date('2026-12-04T12:00:00Z');
  const accrued = calculateAccruedInterest(10000, 10, '2025-12-04', ref);
  assert.ok(accrued > 1040 && accrued < 1060);
  assert.equal(calculateAccruedInterest(10000, 0, '2025-12-04', ref), 0);
});

test('Budget evaluation classifies En Control, Alerta, and Excedido', () => {
  const ok = evaluateBudgetStatus(1000, 500);
  assert.equal(ok.remaining, 500);
  assert.equal(ok.usagePct, 50);
  assert.equal(ok.estado, 'En Control');

  const warn = evaluateBudgetStatus(1000, 850);
  assert.equal(warn.estado, 'Alerta');

  const over = evaluateBudgetStatus(1000, 1150);
  assert.equal(over.remaining, -150);
  assert.equal(over.estado, 'Excedido');
});

test('Dashboard summary aggregates net worth, active liabilities, trading ROI, and budget usage', () => {
  const seed = createSeedData();
  const summary = calculateDashboardSummary(seed);
  // activos = 3950, pasivos activos = 114500, patrimonios = 105000, trading = 7200
  assert.equal(summary.totalActivos, 3950);
  assert.equal(summary.totalDeudas, 114500);
  assert.equal(summary.totalPatrimonios, 105000);
  assert.equal(summary.totalTradingSaldo, 7200);
  assert.equal(summary.netWorth, 3950 - 114500 + 105000 + 7200);
  assert.equal(summary.tradingRoi, 44);
  assert.equal(summary.totalPresupuestoAsignado, 3000);
  assert.equal(summary.totalPresupuestoGastado, 2580);

  const grouped = summarizeBudgetsByGroup(seed.presupuestos);
  assert.equal(grouped.Necesidades.assigned, 1850);
  assert.equal(grouped.Deseos.assigned, 350);
  assert.equal(grouped['Ahorro e Inversión'].assigned, 800);
});

test('Economic calculators: compound interest, loan amortization, inflation, and 50/30/20', () => {
  const compound = calculateCompoundInterest(10000, 200, 8, 10);
  assert.equal(compound.totalContributed, 34000);
  assert.ok(compound.finalBalance > 58000 && compound.finalBalance < 60000);
  assert.equal(compound.yearlySnapshots.length, 10);

  const loan = calculateLoanAmortization(12000, 0, 12);
  assert.equal(loan.monthlyPayment, 1000);
  assert.equal(loan.totalInterest, 0);

  const loanWithRate = calculateLoanAmortization(10000, 12, 12);
  assert.ok(loanWithRate.monthlyPayment > 880 && loanWithRate.monthlyPayment < 895);
  assert.ok(loanWithRate.totalInterest > 650 && loanWithRate.totalInterest < 670);

  const inflation = calculateInflationImpact(1000, 5, 10);
  assert.ok(inflation.futureEquivalentCost > 1620 && inflation.futureEquivalentCost < 1635);
  assert.ok(inflation.realPurchasingPower > 610 && inflation.realPurchasingPower < 620);

  const split = calculateRule503020(4000);
  assert.deepEqual(split, { necesidades: 2000, deseos: 1200, ahorroInversion: 800 });
});

test('Autofill generates valid records for presupuestos and all other modules', () => {
  const tpl = DEFAULT_TEMPLATES[0];
  const budgets = generateModuleRecords('presupuestos', tpl, '2026-12-01', '2026-12-04');
  assert.ok(budgets.length >= 2);
  const assets = generateModuleRecords('activos', tpl, '2026-12-01', '2026-12-04');
  assert.ok(assets.length >= 2);
});

test('Excel serialization and import round-trip preserves records', () => {
  const seed = createSeedData();
  const rows = serializeAppDataToRows(seed);
  const empty = createEmptyData();
  const { nextData, importedCount } = mergeExcelRowsIntoAppData(empty, rows.slice(1));
  assert.equal(importedCount, rows.length - 1);
  assert.equal(nextData.presupuestos.length, seed.presupuestos.length);
  assert.equal(nextData.activos.length, seed.activos.length);
  assert.equal(nextData.pasivos.length, seed.pasivos.length);
});
