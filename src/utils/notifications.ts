import type { AppData, CurrencySymbol } from '../types/finance';
import type {
  CustomReminder,
  EvaluatedAlert,
  NotificationSettings,
} from '../types/notifications';
import { calculateDashboardSummary, evaluateBudgetStatus, calculateDaysRemaining } from './calculations';

export function createDefaultNotificationSettings(): NotificationSettings {
  return {
    enabled: true,
    budgetAlerts: {
      enabled: true,
      thresholdPct: 80,
    },
    liabilityAlerts: {
      enabled: true,
      daysBefore: 3,
    },
    goalAlerts: {
      enabled: true,
      daysBefore: 15,
    },
    tradingAlerts: {
      enabled: true,
      daysBefore: 3,
    },
    pendingIncomeAlerts: {
      enabled: true,
    },
    dailyDigest: {
      enabled: false,
      time: '09:00',
    },
    quietHours: {
      enabled: false,
      start: '22:00',
      end: '07:00',
    },
    notifyOnChanges: true,
    vibrate: true,
    soundEnabled: true,
    customReminders: [],
  };
}

function parseTimeToMinutes(timeStr: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec((timeStr || '').trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function isWithinQuietHours(
  settings: Pick<NotificationSettings, 'quietHours'>,
  now: Date
): boolean {
  if (!settings.quietHours.enabled) return false;
  const startMin = parseTimeToMinutes(settings.quietHours.start);
  const endMin = parseTimeToMinutes(settings.quietHours.end);
  if (startMin === null || endMin === null || startMin === endMin) return false;

  const currentMin = now.getHours() * 60 + now.getMinutes();
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  // Overnight window (e.g. 22:00 -> 07:00)
  return currentMin >= startMin || currentMin < endMin;
}

export function formatLocalDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatAmount(amount: number, sym: CurrencySymbol): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${sym}${safe.toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function evaluateFinancialAlerts(
  data: AppData,
  settings: NotificationSettings,
  sym: CurrencySymbol,
  now: Date = new Date()
): EvaluatedAlert[] {
  const alerts: EvaluatedAlert[] = [];
  const todayStr = formatLocalDateISO(now);

  // 1. Budgets approaching or exceeding threshold
  if (settings.budgetAlerts.enabled) {
    const threshold = Math.max(50, Math.min(100, Number(settings.budgetAlerts.thresholdPct) || 80));
    for (const budget of data.presupuestos) {
      if (budget.montoAsignado <= 0) continue;
      const { usagePct } = evaluateBudgetStatus(budget.montoAsignado, budget.montoGastado);
      if (usagePct >= 100) {
        const excess = Math.max(0, budget.montoGastado - budget.montoAsignado);
        alerts.push({
          id: `budget-over-${budget.id}`,
          dedupeKey: `budget-over:${budget.id}:${todayStr}`,
          category: 'presupuestos',
          severity: 'critical',
          title: `Presupuesto excedido: ${budget.categoria}`,
          body: `Llevas ${formatAmount(budget.montoGastado, sym)} de ${formatAmount(budget.montoAsignado, sym)} (${Math.round(usagePct)}%, exceso de ${formatAmount(excess, sym)}).`,
          targetTab: 'presupuestos',
          tag: `zai-budget-${budget.id}`,
        });
      } else if (usagePct >= threshold) {
        alerts.push({
          id: `budget-warn-${budget.id}`,
          dedupeKey: `budget-warn:${budget.id}:${threshold}:${todayStr}`,
          category: 'presupuestos',
          severity: 'warning',
          title: `Alerta de presupuesto: ${budget.categoria}`,
          body: `Alcanzaste el ${Math.round(usagePct)}% (${formatAmount(budget.montoGastado, sym)} de ${formatAmount(budget.montoAsignado, sym)}).`,
          targetTab: 'presupuestos',
          tag: `zai-budget-${budget.id}`,
        });
      }
    }
  }

  // 2. Active liabilities due soon or overdue
  if (settings.liabilityAlerts.enabled) {
    const daysWindow = Math.max(0, Math.min(60, Number(settings.liabilityAlerts.daysBefore) || 3));
    for (const pasivo of data.pasivos) {
      if (pasivo.estado === 'Pagado' || !pasivo.fechaLimite) continue;
      const daysLeft = calculateDaysRemaining(pasivo.fechaLimite, now);
      if (daysLeft < 0) {
        alerts.push({
          id: `pasivo-overdue-${pasivo.id}`,
          dedupeKey: `pasivo-overdue:${pasivo.id}:${todayStr}`,
          category: 'pasivos',
          severity: 'critical',
          title: `Deuda vencida: ${pasivo.acreedor}`,
          body: `Venció hace ${Math.abs(daysLeft)} día(s). Saldo pendiente: ${formatAmount(pasivo.montoRestante, sym)}.`,
          targetTab: 'pasivos',
          tag: `zai-pasivo-${pasivo.id}`,
        });
      } else if (daysLeft <= daysWindow) {
        const whenText =
          daysLeft === 0 ? 'vence hoy' : daysLeft === 1 ? 'vence mañana' : `vence en ${daysLeft} días`;
        alerts.push({
          id: `pasivo-due-${pasivo.id}`,
          dedupeKey: `pasivo-due:${pasivo.id}:${todayStr}`,
          category: 'pasivos',
          severity: daysLeft <= 1 ? 'critical' : 'warning',
          title: `Pago próximo: ${pasivo.acreedor}`,
          body: `Tu compromiso ${whenText} (${pasivo.fechaLimite}). Saldo: ${formatAmount(pasivo.montoRestante, sym)}.`,
          targetTab: 'pasivos',
          tag: `zai-pasivo-${pasivo.id}`,
        });
      }
    }
  }

  // 3. Financial goals completed or nearing target date
  if (settings.goalAlerts.enabled) {
    const daysWindow = Math.max(1, Math.min(90, Number(settings.goalAlerts.daysBefore) || 15));
    for (const goal of data.objetivos) {
      if (goal.estado === 'Pausado') continue;
      const pct = goal.montoMeta > 0 ? (goal.montoActual / goal.montoMeta) * 100 : 0;
      if (goal.estado === 'Completado' || pct >= 100) {
        alerts.push({
          id: `goal-done-${goal.id}`,
          dedupeKey: `goal-done:${goal.id}`,
          category: 'objetivos',
          severity: 'success',
          title: `Meta alcanzada: ${goal.nombreObjetivo}`,
          body: `Completaste ${formatAmount(goal.montoActual, sym)} de ${formatAmount(goal.montoMeta, sym)}.`,
          targetTab: 'objetivos',
          tag: `zai-goal-${goal.id}`,
        });
      } else if (goal.fechaLimite) {
        const daysLeft = calculateDaysRemaining(goal.fechaLimite, now);
        if (daysLeft >= 0 && daysLeft <= daysWindow) {
          const remainingAmount = Math.max(0, goal.montoMeta - goal.montoActual);
          alerts.push({
            id: `goal-due-${goal.id}`,
            dedupeKey: `goal-due:${goal.id}:${todayStr}`,
            category: 'objetivos',
            severity: 'info',
            title: `Meta próxima: ${goal.nombreObjetivo}`,
            body: `Faltan ${daysLeft} día(s) (${Math.round(pct)}% completado, restan ${formatAmount(remainingAmount, sym)}).`,
            targetTab: 'objetivos',
            tag: `zai-goal-${goal.id}`,
          });
        }
      }
    }
  }

  // 4. Planned trading / investment moves
  if (settings.tradingAlerts.enabled) {
    const daysWindow = Math.max(0, Math.min(30, Number(settings.tradingAlerts.daysBefore) || 3));
    for (const pos of data.trading) {
      if (!pos.fechaMovimiento) continue;
      const daysLeft = calculateDaysRemaining(pos.fechaMovimiento, now);
      if (daysLeft >= 0 && daysLeft <= daysWindow) {
        const whenText =
          daysLeft === 0 ? 'hoy' : daysLeft === 1 ? 'mañana' : `en ${daysLeft} días`;
        alerts.push({
          id: `trading-move-${pos.id}`,
          dedupeKey: `trading-move:${pos.id}:${todayStr}`,
          category: 'trading',
          severity: 'info',
          title: `Movimiento planificado: ${pos.activo}`,
          body: `${pos.proximoMovimientoPlanificado || 'Revisión de posición'} programado para ${whenText} (${pos.fechaMovimiento}).`,
          targetTab: 'trading',
          tag: `zai-trading-${pos.id}`,
        });
      }
    }
  }

  // 5. Pending income / receivables
  if (settings.pendingIncomeAlerts.enabled) {
    const pendingActivos = data.activos.filter((a) => a.estado === 'Pendiente');
    if (pendingActivos.length > 0) {
      const totalPending = pendingActivos.reduce((acc, a) => acc + (a.monto || 0), 0);
      alerts.push({
        id: 'pending-income-summary',
        dedupeKey: `pending-income:${pendingActivos.length}:${Math.round(totalPending)}:${todayStr}`,
        category: 'activos',
        severity: 'info',
        title: `Ingresos pendientes por cobrar (${pendingActivos.length})`,
        body: `Tienes ${formatAmount(totalPending, sym)} pendientes de cobro en Activos.`,
        targetTab: 'activos',
        tag: 'zai-pending-income',
      });
    }
  }

  return alerts;
}

export function evaluateDueCustomReminders(
  reminders: CustomReminder[],
  now: Date = new Date()
): EvaluatedAlert[] {
  const due: EvaluatedAlert[] = [];
  const todayStr = formatLocalDateISO(now);
  const currentMin = now.getHours() * 60 + now.getMinutes();
  const currentDow = now.getDay();

  for (const rem of reminders) {
    if (!rem.enabled) continue;
    const targetMin = parseTimeToMinutes(rem.time);
    if (targetMin === null) continue;
    if (currentMin < targetMin) continue;

    if (rem.frequency === 'Una vez') {
      const targetDate = rem.date || todayStr;
      if (targetDate !== todayStr) continue;
      const key = `once:${rem.id}:${targetDate}`;
      if (rem.lastTriggeredKey === key) continue;
      due.push({
        id: `rem-${rem.id}`,
        dedupeKey: key,
        category: 'recordatorio',
        severity: 'info',
        title: rem.title || 'Recordatorio financiero',
        body: rem.message || 'Tienes un recordatorio programado en Zai Analytics.',
        targetTab: rem.targetTab || 'dashboard',
        tag: `zai-rem-${rem.id}`,
      });
    } else if (rem.frequency === 'Semanal') {
      const expectedDow = typeof rem.dayOfWeek === 'number' ? rem.dayOfWeek : 1;
      if (currentDow !== expectedDow) continue;
      const key = `weekly:${rem.id}:${todayStr}`;
      if (rem.lastTriggeredKey === key) continue;
      due.push({
        id: `rem-${rem.id}`,
        dedupeKey: key,
        category: 'recordatorio',
        severity: 'info',
        title: rem.title || 'Recordatorio semanal',
        body: rem.message || 'Revisión financiera semanal programada.',
        targetTab: rem.targetTab || 'dashboard',
        tag: `zai-rem-${rem.id}`,
      });
    } else {
      // Diario
      const key = `daily:${rem.id}:${todayStr}`;
      if (rem.lastTriggeredKey === key) continue;
      due.push({
        id: `rem-${rem.id}`,
        dedupeKey: key,
        category: 'recordatorio',
        severity: 'info',
        title: rem.title || 'Recordatorio diario',
        body: rem.message || 'Momento de revisar tus finanzas en Zai Analytics.',
        targetTab: rem.targetTab || 'dashboard',
        tag: `zai-rem-${rem.id}`,
      });
    }
  }

  return due;
}

export function evaluateDailyDigest(
  data: AppData,
  settings: NotificationSettings,
  sym: CurrencySymbol,
  profileName: string,
  now: Date = new Date()
): EvaluatedAlert | null {
  if (!settings.dailyDigest.enabled) return null;
  const targetMin = parseTimeToMinutes(settings.dailyDigest.time);
  if (targetMin === null) return null;
  const currentMin = now.getHours() * 60 + now.getMinutes();
  if (currentMin < targetMin) return null;

  const todayStr = formatLocalDateISO(now);
  const summary = calculateDashboardSummary(data);

  return {
    id: `digest-${todayStr}`,
    dedupeKey: `daily-digest:${todayStr}`,
    category: 'resumen',
    severity: 'info',
    title: `Resumen financiero · ${profileName}`,
    body: `Patrimonio neto: ${formatAmount(summary.netWorth, sym)} · Deudas activas: ${formatAmount(summary.totalDeudas, sym)} · Presupuesto usado: ${Math.round(summary.presupuestoUsoPct)}%.`,
    targetTab: 'dashboard',
    tag: 'zai-daily-digest',
  };
}

export function sanitizeNotificationSettings(raw: unknown): NotificationSettings {
  const defaults = createDefaultNotificationSettings();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<NotificationSettings>;

  const validReminders: CustomReminder[] = Array.isArray(obj.customReminders)
    ? obj.customReminders
        .filter((r): r is CustomReminder => Boolean(r && typeof r === 'object' && typeof r.id === 'string'))
        .slice(0, 25)
        .map((r) => ({
          id: String(r.id).slice(0, 60),
          title: String(r.title || 'Recordatorio').slice(0, 80),
          message: String(r.message || '').slice(0, 200),
          time: /^\d{1,2}:\d{2}$/.test(String(r.time || '')) ? String(r.time) : '09:00',
          frequency:
            r.frequency === 'Diario' || r.frequency === 'Semanal' || r.frequency === 'Una vez'
              ? r.frequency
              : 'Diario',
          dayOfWeek:
            typeof r.dayOfWeek === 'number' && r.dayOfWeek >= 0 && r.dayOfWeek <= 6
              ? r.dayOfWeek
              : 1,
          date: typeof r.date === 'string' ? r.date.slice(0, 10) : undefined,
          targetTab: r.targetTab || 'dashboard',
          enabled: r.enabled !== false,
          lastTriggeredKey: typeof r.lastTriggeredKey === 'string' ? r.lastTriggeredKey : undefined,
        }))
    : [];

  return {
    enabled: obj.enabled !== false,
    budgetAlerts: {
      enabled: obj.budgetAlerts?.enabled !== false,
      thresholdPct: Math.max(
        50,
        Math.min(100, Number(obj.budgetAlerts?.thresholdPct ?? defaults.budgetAlerts.thresholdPct) || 80)
      ),
    },
    liabilityAlerts: {
      enabled: obj.liabilityAlerts?.enabled !== false,
      daysBefore: Math.max(
        0,
        Math.min(60, Number(obj.liabilityAlerts?.daysBefore ?? defaults.liabilityAlerts.daysBefore) || 3)
      ),
    },
    goalAlerts: {
      enabled: obj.goalAlerts?.enabled !== false,
      daysBefore: Math.max(
        1,
        Math.min(90, Number(obj.goalAlerts?.daysBefore ?? defaults.goalAlerts.daysBefore) || 15)
      ),
    },
    tradingAlerts: {
      enabled: obj.tradingAlerts?.enabled !== false,
      daysBefore: Math.max(
        0,
        Math.min(30, Number(obj.tradingAlerts?.daysBefore ?? defaults.tradingAlerts.daysBefore) || 3)
      ),
    },
    pendingIncomeAlerts: {
      enabled: obj.pendingIncomeAlerts?.enabled !== false,
    },
    dailyDigest: {
      enabled: Boolean(obj.dailyDigest?.enabled),
      time: /^\d{1,2}:\d{2}$/.test(String(obj.dailyDigest?.time || ''))
        ? String(obj.dailyDigest?.time)
        : defaults.dailyDigest.time,
    },
    quietHours: {
      enabled: Boolean(obj.quietHours?.enabled),
      start: /^\d{1,2}:\d{2}$/.test(String(obj.quietHours?.start || ''))
        ? String(obj.quietHours?.start)
        : defaults.quietHours.start,
      end: /^\d{1,2}:\d{2}$/.test(String(obj.quietHours?.end || ''))
        ? String(obj.quietHours?.end)
        : defaults.quietHours.end,
    },
    notifyOnChanges: obj.notifyOnChanges !== false,
    vibrate: obj.vibrate !== false,
    soundEnabled: obj.soundEnabled !== false,
    customReminders: validReminders,
  };
}
