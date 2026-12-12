import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultNotificationSettings,
  evaluateDailyDigest,
  evaluateDueCustomReminders,
  evaluateFinancialAlerts,
  isWithinQuietHours,
  sanitizeNotificationSettings,
} from './notifications';
import type { AppData } from '../types/finance';

function makeSampleData(): AppData {
  return {
    presupuestos: [
      {
        id: 'pre-1',
        fecha: '2026-12-01',
        categoria: 'Alimentación',
        grupo: 'Necesidades',
        mes: '2026-12',
        montoAsignado: 500,
        montoGastado: 425, // 85%
        frecuencia: 'Mensual',
        estado: 'Alerta',
      },
      {
        id: 'pre-2',
        fecha: '2026-12-01',
        categoria: 'Ocio',
        grupo: 'Deseos',
        mes: '2026-12',
        montoAsignado: 200,
        montoGastado: 240, // 120%
        frecuencia: 'Mensual',
        estado: 'Excedido',
      },
    ],
    activos: [
      {
        id: 'act-1',
        fecha: '2026-12-10',
        concepto: 'Consultoría',
        categoria: 'Freelance',
        monto: 950,
        metodoPago: 'Transferencia',
        fechaGeneracion: '2026-12-10',
        fechaPagoRecibido: '',
        estado: 'Pendiente',
      },
    ],
    pasivos: [
      {
        id: 'pas-1',
        fecha: '2026-12-01',
        acreedor: 'Tarjeta Visa',
        montoTotal: 1200,
        montoRestante: 450,
        fechaIngreso: '2026-12-01',
        fechaLimite: '2026-12-14', // 2 days from Dec 12
        tasaInteres: 24,
        estado: 'Activo',
      },
    ],
    patrimonios: [],
    trading: [
      {
        id: 'trd-1',
        fecha: '2026-12-01',
        activo: 'VWRA ETF',
        montoInvertido: 2000,
        saldoActual: 2150,
        rendimiento: 7.5,
        proximoMovimientoPlanificado: 'Aporte DCA $300',
        fechaMovimiento: '2026-12-13', // 1 day from Dec 12
        nivelRiesgo: 'Medio',
      },
    ],
    objetivos: [
      {
        id: 'obj-1',
        fecha: '2026-12-01',
        nombreObjetivo: 'Fondo de Emergencia',
        montoMeta: 5000,
        montoActual: 5000,
        fechaLimite: '2027-06-01',
        aportacionMensualPlanificada: 300,
        prioridad: 'Alta',
        estado: 'Completado',
      },
    ],
  };
}

test('isWithinQuietHours handles overnight and daytime windows accurately', () => {
  const overnight = {
    quietHours: { enabled: true, start: '22:00', end: '07:00' },
  };
  assert.equal(isWithinQuietHours(overnight, new Date(2026, 11, 12, 23, 30)), true);
  assert.equal(isWithinQuietHours(overnight, new Date(2026, 11, 12, 6, 45)), true);
  assert.equal(isWithinQuietHours(overnight, new Date(2026, 11, 12, 12, 0)), false);

  const daytime = {
    quietHours: { enabled: true, start: '13:00', end: '15:00' },
  };
  assert.equal(isWithinQuietHours(daytime, new Date(2026, 11, 12, 14, 0)), true);
  assert.equal(isWithinQuietHours(daytime, new Date(2026, 11, 12, 15, 0)), false);

  const disabled = {
    quietHours: { enabled: false, start: '22:00', end: '07:00' },
  };
  assert.equal(isWithinQuietHours(disabled, new Date(2026, 11, 12, 23, 30)), false);
});

test('evaluateFinancialAlerts honors enabled flags and configurable thresholds', () => {
  const now = new Date(2026, 11, 12, 10, 0); // 2026-12-12
  const data = makeSampleData();
  const settings = createDefaultNotificationSettings();

  const allAlerts = evaluateFinancialAlerts(data, settings, '$', now);
  assert.equal(allAlerts.some((a) => a.id === 'budget-warn-pre-1'), true);
  assert.equal(allAlerts.some((a) => a.id === 'budget-over-pre-2'), true);
  assert.equal(allAlerts.some((a) => a.id === 'pasivo-due-pas-1'), true);
  assert.equal(allAlerts.some((a) => a.id === 'goal-done-obj-1'), true);
  assert.equal(allAlerts.some((a) => a.id === 'trading-move-trd-1'), true);
  assert.equal(allAlerts.some((a) => a.id === 'pending-income-summary'), true);

  // Raise budget threshold to 90% and disable pending income + trading
  const stricter = {
    ...settings,
    budgetAlerts: { enabled: true, thresholdPct: 90 },
    tradingAlerts: { enabled: false, daysBefore: 3 },
    pendingIncomeAlerts: { enabled: false },
  };
  const filtered = evaluateFinancialAlerts(data, stricter, '$', now);
  assert.equal(filtered.some((a) => a.id === 'budget-warn-pre-1'), false);
  assert.equal(filtered.some((a) => a.id === 'budget-over-pre-2'), true);
  assert.equal(filtered.some((a) => a.id === 'trading-move-trd-1'), false);
  assert.equal(filtered.some((a) => a.id === 'pending-income-summary'), false);
});

test('evaluateDueCustomReminders and evaluateDailyDigest honor schedule and deduplication', () => {
  const saturdayMorning = new Date(2026, 11, 12, 9, 15); // Sat Dec 12 2026, dow=6
  const reminders = [
    {
      id: 'r1',
      title: 'Revisar gastos',
      message: 'Registrar compras del día',
      time: '09:00',
      frequency: 'Diario' as const,
      targetTab: 'presupuestos' as const,
      enabled: true,
    },
    {
      id: 'r2',
      title: 'Pago futuro',
      message: 'Más tarde',
      time: '18:00',
      frequency: 'Diario' as const,
      targetTab: 'pasivos' as const,
      enabled: true,
    },
    {
      id: 'r3',
      title: 'Revisión sábado',
      message: 'Revisar cartera',
      time: '08:30',
      frequency: 'Semanal' as const,
      dayOfWeek: 6,
      targetTab: 'trading' as const,
      enabled: true,
    },
  ];

  const due = evaluateDueCustomReminders(reminders, saturdayMorning);
  assert.equal(due.length, 2);
  assert.equal(due[0].id, 'rem-r1');
  assert.equal(due[1].id, 'rem-r3');

  // Marking r1 as triggered today prevents duplicate firing
  const afterTrigger = evaluateDueCustomReminders(
    [{ ...reminders[0], lastTriggeredKey: due[0].dedupeKey }],
    saturdayMorning
  );
  assert.equal(afterTrigger.length, 0);

  // Daily digest fires at or after scheduled time when enabled
  const settings = {
    ...createDefaultNotificationSettings(),
    dailyDigest: { enabled: true, time: '09:00' },
  };
  const digest = evaluateDailyDigest(makeSampleData(), settings, '$', 'Personal', saturdayMorning);
  assert.ok(digest);
  assert.match(digest.title, /Personal/);
});

test('sanitizeNotificationSettings clamps malformed values safely', () => {
  const cleaned = sanitizeNotificationSettings({
    budgetAlerts: { enabled: true, thresholdPct: 999 },
    liabilityAlerts: { enabled: true, daysBefore: -5 },
    customReminders: [{ id: 'x', title: 'Test', time: 'bad', frequency: 'INVALID', enabled: true }],
  });
  assert.equal(cleaned.budgetAlerts.thresholdPct, 100);
  assert.equal(cleaned.liabilityAlerts.daysBefore, 0);
  assert.equal(cleaned.customReminders[0].time, '09:00');
  assert.equal(cleaned.customReminders[0].frequency, 'Diario');
});
