import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  Clock,
  Info,
  Monitor,
  Moon,
  Plus,
  Send,
  Smartphone,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { AppData, FinancialProfile, TabId } from '../types/finance';
import type {
  CustomReminder,
  EvaluatedAlert,
  NotificationHistoryItem,
  NotificationSettings,
  ReminderFrequency,
} from '../types/notifications';
import type { DeviceNotificationCapabilities } from '../services/notificationService';
import { evaluateFinancialAlerts, isWithinQuietHours } from '../utils/notifications';
import { createUid, todayISO } from '../utils/autofill';
import { PWAInstallButton } from './PWAInstallButton';

interface NotificationsViewProps {
  activeProfile: FinancialProfile;
  data: AppData;
  settings: NotificationSettings;
  capabilities: DeviceNotificationCapabilities;
  history: NotificationHistoryItem[];
  onUpdateSettings: (next: NotificationSettings) => void;
  onRequestPermission: () => Promise<void>;
  onSendTestNotification: () => Promise<void>;
  onSendSingleAlert: (alert: EvaluatedAlert) => Promise<void>;
  onEvaluateAndSendAll: () => Promise<void>;
  onMarkAllRead: () => void;
  onClearHistory: () => void;
  onNavigate: (tab: TabId) => void;
}

const WEEKDAYS = [
  { value: 1, label: 'Lunes' },
  { value: 2, label: 'Martes' },
  { value: 3, label: 'Miércoles' },
  { value: 4, label: 'Jueves' },
  { value: 5, label: 'Viernes' },
  { value: 6, label: 'Sábado' },
  { value: 0, label: 'Domingo' },
];

const MODULE_OPTIONS: Array<{ value: TabId; label: string }> = [
  { value: 'dashboard', label: 'Dashboard' },
  { value: 'presupuestos', label: 'Presupuestos' },
  { value: 'activos', label: 'Activos (Ingresos)' },
  { value: 'pasivos', label: 'Pasivos (Deudas)' },
  { value: 'patrimonios', label: 'Patrimonios' },
  { value: 'trading', label: 'Trading & Inversión' },
  { value: 'objetivos', label: 'Objetivos' },
  { value: 'asistente', label: 'Asistente IA' },
];

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  testId?: string;
  disabled?: boolean;
}> = ({ checked, onChange, label, testId, disabled = false }) => (
  <button
    type="button"
    role="switch"
    data-testid={testId}
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bfdd31] disabled:opacity-45 cursor-pointer ${
      checked
        ? 'bg-[#bfdd31] border-[#bfdd31]'
        : 'bg-[#0f1412] border-[#2e453a]'
    }`}
  >
    <span
      className={`inline-block h-4 w-4 rounded-full transition-transform ${
        checked ? 'translate-x-5.5 bg-[#0f1412]' : 'translate-x-1 bg-[#98aba2]'
      }`}
    />
  </button>
);

function formatHistoryTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  activeProfile,
  data,
  settings,
  capabilities,
  history,
  onUpdateSettings,
  onRequestPermission,
  onSendTestNotification,
  onSendSingleAlert,
  onEvaluateAndSendAll,
  onMarkAllRead,
  onClearHistory,
  onNavigate,
}) => {
  const [requesting, setRequesting] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [sendingAll, setSendingAll] = useState(false);

  // Custom reminder form state
  const [remTitle, setRemTitle] = useState('');
  const [remMessage, setRemMessage] = useState('');
  const [remTime, setRemTime] = useState('09:00');
  const [remFrequency, setRemFrequency] = useState<ReminderFrequency>('Diario');
  const [remWeekday, setRemWeekday] = useState<number>(5); // Viernes
  const [remDate, setRemDate] = useState<string>(todayISO());
  const [remTargetTab, setRemTargetTab] = useState<TabId>('presupuestos');
  const [remError, setRemError] = useState<string | null>(null);

  const sym = activeProfile.currencySymbol || '$';

  const liveAlerts = useMemo(
    () => evaluateFinancialAlerts(data, settings, sym),
    [data, settings, sym]
  );

  const quietNow = useMemo(() => isWithinQuietHours(settings, new Date()), [settings]);

  const unreadCount = useMemo(() => history.filter((item) => !item.read).length, [history]);

  const platformLabel =
    capabilities.platform === 'android'
      ? 'Android (Celular)'
      : capabilities.platform === 'ios'
      ? 'iPhone / iPad'
      : 'PC / Escritorio';

  const permissionLabel = capabilities.requiresIosHomeScreen
    ? 'Instala la app en iPhone para activar'
    : capabilities.permission === 'granted'
    ? 'Permiso concedido en este dispositivo'
    : capabilities.permission === 'denied'
    ? 'Bloqueadas en la configuración del navegador'
    : capabilities.permission === 'default'
    ? 'Pendiente de autorización del navegador'
    : 'Notificaciones del sistema no disponibles';

  const handleRequestPermissionClick = async () => {
    setRequesting(true);
    try {
      await onRequestPermission();
    } finally {
      setRequesting(false);
    }
  };

  const handleTestClick = async () => {
    setSendingTest(true);
    try {
      await onSendTestNotification();
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendAllClick = async () => {
    setSendingAll(true);
    try {
      await onEvaluateAndSendAll();
    } finally {
      setSendingAll(false);
    }
  };

  const handleAddReminder = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = remTitle.trim();
    if (cleanTitle.length < 2) {
      setRemError('Escribe un título breve para tu recordatorio.');
      return;
    }
    setRemError(null);
    const nextReminder: CustomReminder = {
      id: createUid('rem'),
      title: cleanTitle.slice(0, 80),
      message: remMessage.trim().slice(0, 200),
      time: remTime || '09:00',
      frequency: remFrequency,
      dayOfWeek: remFrequency === 'Semanal' ? remWeekday : undefined,
      date: remFrequency === 'Una vez' ? remDate || todayISO() : undefined,
      targetTab: remTargetTab,
      enabled: true,
    };
    onUpdateSettings({
      ...settings,
      customReminders: [nextReminder, ...settings.customReminders],
    });
    setRemTitle('');
    setRemMessage('');
  };

  const handleToggleReminder = (id: string, enabled: boolean) => {
    onUpdateSettings({
      ...settings,
      customReminders: settings.customReminders.map((r) =>
        r.id === id ? { ...r, enabled } : r
      ),
    });
  };

  const handleDeleteReminder = (id: string) => {
    onUpdateSettings({
      ...settings,
      customReminders: settings.customReminders.filter((r) => r.id !== id),
    });
  };

  return (
    <div className="space-y-6">
      {/* Device & OS Permission Banner */}
      <section
        aria-label="Estado de notificaciones del dispositivo"
        className="bg-[#17201c] border border-[#2e453a] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
      >
        <div className="space-y-2 min-w-0">
          <div className="flex items-center gap-2.5 text-white">
            {capabilities.platform === 'desktop' ? (
              <Monitor className="w-5 h-5 text-[#bfdd31] shrink-0" />
            ) : (
              <Smartphone className="w-5 h-5 text-[#bfdd31] shrink-0" />
            )}
            <h2 className="text-base font-extrabold tracking-tight">
              Notificaciones en PC y Celular
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#98aba2]">
            <span>Dispositivo: <strong className="text-[#e3ece8]">{platformLabel}</strong></span>
            <span>
              Estado:{' '}
              <strong
                className={
                  capabilities.permission === 'granted'
                    ? 'text-[#bfdd31] font-semibold'
                    : capabilities.permission === 'denied'
                    ? 'text-red-300 font-semibold'
                    : 'text-[#d9a324] font-semibold'
                }
              >
                {permissionLabel}
              </strong>
            </span>
            <span>
              Perfil: <strong className="text-[#e3ece8]">{activeProfile.name}</strong>
            </span>
          </div>

          {capabilities.requiresIosHomeScreen && (
            <p className="text-xs text-[#d9a324] leading-relaxed max-w-2xl">
              En iPhone y iPad, Apple exige instalar Zai Analytics en la pantalla de inicio para
              recibir alertas nativas: toca <strong>Compartir</strong> en Safari y elige{' '}
              <strong>Añadir a pantalla de inicio</strong>.
            </p>
          )}

          {capabilities.permission === 'denied' && (
            <p className="text-xs text-red-200 leading-relaxed max-w-2xl">
              El navegador bloqueó el permiso de notificaciones. Haz clic en el candado junto a la
              dirección web, cambia <strong>Notificaciones</strong> a <strong>Permitir</strong> y
              recarga la página. Mientras tanto, las alertas seguirán llegando dentro de la app.
            </p>
          )}

          {capabilities.isEmbeddedIframe && capabilities.permission !== 'granted' && (
            <p className="text-xs text-[#98aba2] leading-relaxed max-w-2xl">
              Nota: si abres la app dentro de una vista embebida, el navegador puede restringir el
              cuadro de permiso del sistema. Ábrela en una pestaña directa o instálala como app en
              tu PC o celular para recibir avisos en la barra de notificaciones.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-[#0f1412] border border-[#2e453a]">
            <span className="text-xs font-semibold text-[#e3ece8] whitespace-nowrap">
              Sistema activo
            </span>
            <ToggleSwitch
              checked={settings.enabled}
              onChange={(enabled) => onUpdateSettings({ ...settings, enabled })}
              label="Activar o pausar todas las notificaciones"
              testId="notif-master-switch"
            />
          </div>

          {capabilities.supported && capabilities.permission !== 'granted' && (
            <button
              type="button"
              data-testid="notif-enable-os-btn"
              disabled={requesting || capabilities.permission === 'denied'}
              onClick={() => void handleRequestPermissionClick()}
              className="min-h-[42px] px-4 py-2 bg-[#bfdd31] hover:bg-[#cde847] disabled:opacity-50 text-[#0f1412] rounded-lg text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Bell className="w-4 h-4 shrink-0" />
              {requesting ? 'Solicitando permiso...' : 'Activar en este dispositivo'}
            </button>
          )}

          <button
            type="button"
            data-testid="notif-send-test-btn"
            disabled={sendingTest}
            onClick={() => void handleTestClick()}
            className="min-h-[42px] px-4 py-2 bg-[#2e453a] hover:bg-[#3a5749] disabled:opacity-50 text-white border border-[#bfdd31]/30 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Send className="w-4 h-4 text-[#bfdd31] shrink-0" />
            {sendingTest ? 'Enviando...' : 'Probar notificación'}
          </button>

          <PWAInstallButton />
        </div>
      </section>

      {/* Main 2-Column Configuration & Live Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Configurable Rules & Custom Reminders */}
        <div className="lg:col-span-7 space-y-6">
          {/* Configurable Financial Categories */}
          <section className="bg-[#17201c] border border-[#2e453a] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#2e453a]/60">
              <h3 className="text-sm font-extrabold text-white">
                Qué notificaciones quieres recibir
              </h3>
              <p className="text-xs text-[#98aba2] mt-0.5">
                Activa o desactiva cada categoría y ajusta los umbrales a tu medida.
              </p>
            </div>

            <div className="divide-y divide-[#2e453a]/50">
              {/* 1. Budgets */}
              <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#e3ece8]">
                      Presupuestos al límite o excedidos
                    </span>
                  </div>
                  <p className="text-xs text-[#98aba2]">
                    Avisa cuando una categoría supera el porcentaje configurado o rebasa su tope.
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <label htmlFor="budget-threshold-select" className="sr-only">
                    Umbral de alerta de presupuesto
                  </label>
                  <select
                    id="budget-threshold-select"
                    data-testid="notif-budget-threshold"
                    disabled={!settings.enabled || !settings.budgetAlerts.enabled}
                    value={settings.budgetAlerts.thresholdPct}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        budgetAlerts: {
                          ...settings.budgetAlerts,
                          thresholdPct: Number(e.target.value),
                        },
                      })
                    }
                    className="bg-[#0f1412] border border-[#2e453a] rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:border-[#bfdd31] focus:outline-none disabled:opacity-45"
                  >
                    <option value={60}>Desde 60%</option>
                    <option value={70}>Desde 70%</option>
                    <option value={75}>Desde 75%</option>
                    <option value={80}>Desde 80%</option>
                    <option value={90}>Desde 90%</option>
                    <option value={100}>Solo excedidos (100%)</option>
                  </select>
                  <ToggleSwitch
                    checked={settings.budgetAlerts.enabled}
                    disabled={!settings.enabled}
                    onChange={(enabled) =>
                      onUpdateSettings({
                        ...settings,
                        budgetAlerts: { ...settings.budgetAlerts, enabled },
                      })
                    }
                    label="Activar alertas de presupuestos"
                    testId="notif-switch-budgets"
                  />
                </div>
              </div>

              {/* 2. Liabilities */}
              <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <span className="block text-sm font-bold text-[#e3ece8]">
                    Vencimientos de pasivos y deudas
                  </span>
                  <p className="text-xs text-[#98aba2]">
                    Recordatorio antes de la fecha límite de pago y aviso inmediato si una deuda vence.
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <label htmlFor="liability-days-select" className="sr-only">
                    Anticipación de alertas de pasivos
                  </label>
                  <select
                    id="liability-days-select"
                    data-testid="notif-liability-days"
                    disabled={!settings.enabled || !settings.liabilityAlerts.enabled}
                    value={settings.liabilityAlerts.daysBefore}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        liabilityAlerts: {
                          ...settings.liabilityAlerts,
                          daysBefore: Number(e.target.value),
                        },
                      })
                    }
                    className="bg-[#0f1412] border border-[#2e453a] rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:border-[#bfdd31] focus:outline-none disabled:opacity-45"
                  >
                    <option value={0}>El mismo día</option>
                    <option value={1}>1 día antes</option>
                    <option value={3}>3 días antes</option>
                    <option value={5}>5 días antes</option>
                    <option value={7}>7 días antes</option>
                    <option value={15}>15 días antes</option>
                  </select>
                  <ToggleSwitch
                    checked={settings.liabilityAlerts.enabled}
                    disabled={!settings.enabled}
                    onChange={(enabled) =>
                      onUpdateSettings({
                        ...settings,
                        liabilityAlerts: { ...settings.liabilityAlerts, enabled },
                      })
                    }
                    label="Activar alertas de pasivos y deudas"
                    testId="notif-switch-liabilities"
                  />
                </div>
              </div>

              {/* 3. Goals */}
              <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <span className="block text-sm font-bold text-[#e3ece8]">
                    Objetivos y metas financieras
                  </span>
                  <p className="text-xs text-[#98aba2]">
                    Notifica cuando completas una meta o cuando se acerca su fecha objetivo.
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <label htmlFor="goal-days-select" className="sr-only">
                    Anticipación de alertas de objetivos
                  </label>
                  <select
                    id="goal-days-select"
                    disabled={!settings.enabled || !settings.goalAlerts.enabled}
                    value={settings.goalAlerts.daysBefore}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        goalAlerts: {
                          ...settings.goalAlerts,
                          daysBefore: Number(e.target.value),
                        },
                      })
                    }
                    className="bg-[#0f1412] border border-[#2e453a] rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:border-[#bfdd31] focus:outline-none disabled:opacity-45"
                  >
                    <option value={7}>7 días antes</option>
                    <option value={15}>15 días antes</option>
                    <option value={30}>30 días antes</option>
                  </select>
                  <ToggleSwitch
                    checked={settings.goalAlerts.enabled}
                    disabled={!settings.enabled}
                    onChange={(enabled) =>
                      onUpdateSettings({
                        ...settings,
                        goalAlerts: { ...settings.goalAlerts, enabled },
                      })
                    }
                    label="Activar alertas de objetivos financieros"
                    testId="notif-switch-goals"
                  />
                </div>
              </div>

              {/* 4. Trading / Investments */}
              <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <span className="block text-sm font-bold text-[#e3ece8]">
                    Movimientos de Trading e Inversión
                  </span>
                  <p className="text-xs text-[#98aba2]">
                    Avisa antes de tus aportes DCA, rebalanceos o fechas de movimiento planificadas.
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <label htmlFor="trading-days-select" className="sr-only">
                    Anticipación de alertas de trading
                  </label>
                  <select
                    id="trading-days-select"
                    disabled={!settings.enabled || !settings.tradingAlerts.enabled}
                    value={settings.tradingAlerts.daysBefore}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        tradingAlerts: {
                          ...settings.tradingAlerts,
                          daysBefore: Number(e.target.value),
                        },
                      })
                    }
                    className="bg-[#0f1412] border border-[#2e453a] rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:border-[#bfdd31] focus:outline-none disabled:opacity-45"
                  >
                    <option value={0}>El mismo día</option>
                    <option value={1}>1 día antes</option>
                    <option value={3}>3 días antes</option>
                    <option value={7}>7 días antes</option>
                  </select>
                  <ToggleSwitch
                    checked={settings.tradingAlerts.enabled}
                    disabled={!settings.enabled}
                    onChange={(enabled) =>
                      onUpdateSettings({
                        ...settings,
                        tradingAlerts: { ...settings.tradingAlerts, enabled },
                      })
                    }
                    label="Activar alertas de movimientos de trading e inversión"
                    testId="notif-switch-trading"
                  />
                </div>
              </div>

              {/* 5. Pending Income */}
              <div className="p-5 flex items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <span className="block text-sm font-bold text-[#e3ece8]">
                    Ingresos pendientes por cobrar
                  </span>
                  <p className="text-xs text-[#98aba2]">
                    Resumen de cobros marcados como Pendiente en el módulo de Activos.
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.pendingIncomeAlerts.enabled}
                  disabled={!settings.enabled}
                  onChange={(enabled) =>
                    onUpdateSettings({
                      ...settings,
                      pendingIncomeAlerts: { enabled },
                    })
                  }
                  label="Activar alertas de ingresos pendientes"
                  testId="notif-switch-income"
                />
              </div>

              {/* 6. Daily Digest */}
              <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <span className="block text-sm font-bold text-[#e3ece8]">
                    Resumen financiero diario
                  </span>
                  <p className="text-xs text-[#98aba2]">
                    Envía un pulso rápido con tu patrimonio neto, deudas activas y uso de presupuesto.
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <label htmlFor="daily-digest-time" className="sr-only">
                    Hora del resumen diario
                  </label>
                  <input
                    id="daily-digest-time"
                    type="time"
                    disabled={!settings.enabled || !settings.dailyDigest.enabled}
                    value={settings.dailyDigest.time}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        dailyDigest: { ...settings.dailyDigest, time: e.target.value || '09:00' },
                      })
                    }
                    className="bg-[#0f1412] border border-[#2e453a] rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:border-[#bfdd31] focus:outline-none disabled:opacity-45"
                  />
                  <ToggleSwitch
                    checked={settings.dailyDigest.enabled}
                    disabled={!settings.enabled}
                    onChange={(enabled) =>
                      onUpdateSettings({
                        ...settings,
                        dailyDigest: { ...settings.dailyDigest, enabled },
                      })
                    }
                    label="Activar resumen financiero diario"
                    testId="notif-switch-digest"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Delivery Behavior & Quiet Hours */}
          <section className="bg-[#17201c] border border-[#2e453a] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#2e453a]/60">
              <h3 className="text-sm font-extrabold text-white">
                Horario silencioso y comportamiento en dispositivo
              </h3>
              <p className="text-xs text-[#98aba2] mt-0.5">
                Controla cuándo y cómo suenan o vibran los avisos en tu PC y celular.
              </p>
            </div>

            <div className="divide-y divide-[#2e453a]/50">
              <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Moon className="w-4 h-4 text-[#d9a324] shrink-0" />
                    <span className="text-sm font-bold text-[#e3ece8]">
                      Horario silencioso (No molestar)
                    </span>
                  </div>
                  <p className="text-xs text-[#98aba2]">
                    Pausa las notificaciones automáticas durante el rango horario seleccionado.
                    {quietNow && settings.quietHours.enabled && (
                      <span className="ml-1.5 text-[#d9a324] font-semibold">
                        Activo ahora mismo.
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <label htmlFor="quiet-start-input" className="sr-only">
                    Inicio de horario silencioso
                  </label>
                  <input
                    id="quiet-start-input"
                    type="time"
                    disabled={!settings.enabled || !settings.quietHours.enabled}
                    value={settings.quietHours.start}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        quietHours: { ...settings.quietHours, start: e.target.value || '22:00' },
                      })
                    }
                    className="bg-[#0f1412] border border-[#2e453a] rounded-lg px-2 py-1.5 text-xs font-mono tabular-nums text-white focus:border-[#bfdd31] focus:outline-none disabled:opacity-45"
                  />
                  <span className="text-xs text-[#98aba2]">a</span>
                  <label htmlFor="quiet-end-input" className="sr-only">
                    Fin de horario silencioso
                  </label>
                  <input
                    id="quiet-end-input"
                    type="time"
                    disabled={!settings.enabled || !settings.quietHours.enabled}
                    value={settings.quietHours.end}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        quietHours: { ...settings.quietHours, end: e.target.value || '07:00' },
                      })
                    }
                    className="bg-[#0f1412] border border-[#2e453a] rounded-lg px-2 py-1.5 text-xs font-mono tabular-nums text-white focus:border-[#bfdd31] focus:outline-none disabled:opacity-45"
                  />
                  <ToggleSwitch
                    checked={settings.quietHours.enabled}
                    disabled={!settings.enabled}
                    onChange={(enabled) =>
                      onUpdateSettings({
                        ...settings,
                        quietHours: { ...settings.quietHours, enabled },
                      })
                    }
                    label="Activar horario silencioso"
                    testId="notif-switch-quiet"
                  />
                </div>
              </div>

              <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="block text-xs font-bold text-[#e3ece8]">
                      Alertas al guardar
                    </span>
                    <span className="block text-[11px] text-[#98aba2]">
                      Tras gastos o facturas IA
                    </span>
                  </div>
                  <ToggleSwitch
                    checked={settings.notifyOnChanges}
                    disabled={!settings.enabled}
                    onChange={(notifyOnChanges) =>
                      onUpdateSettings({ ...settings, notifyOnChanges })
                    }
                    label="Notificar inmediatamente al detectar alertas tras guardar cambios"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#e3ece8]">
                      <Volume2 className="w-3.5 h-3.5 text-[#98aba2]" />
                      Sonido
                    </span>
                    <span className="block text-[11px] text-[#98aba2]">
                      Tono del sistema
                    </span>
                  </div>
                  <ToggleSwitch
                    checked={settings.soundEnabled}
                    disabled={!settings.enabled}
                    onChange={(soundEnabled) => onUpdateSettings({ ...settings, soundEnabled })}
                    label="Activar sonido en notificaciones del sistema"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#e3ece8]">
                      <Smartphone className="w-3.5 h-3.5 text-[#98aba2]" />
                      Vibración
                    </span>
                    <span className="block text-[11px] text-[#98aba2]">
                      En teléfonos Android
                    </span>
                  </div>
                  <ToggleSwitch
                    checked={settings.vibrate}
                    disabled={!settings.enabled}
                    onChange={(vibrate) => onUpdateSettings({ ...settings, vibrate })}
                    label="Activar vibración en celular"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Custom Scheduled Reminders */}
          <section className="bg-[#17201c] border border-[#2e453a] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#2e453a]/60">
              <h3 className="text-sm font-extrabold text-white">
                Recordatorios personalizados
              </h3>
              <p className="text-xs text-[#98aba2] mt-0.5">
                Programa tus propios avisos recurrentes o puntuales para revisar facturas, inversiones o pagos.
              </p>
            </div>

            <form onSubmit={handleAddReminder} className="p-5 space-y-4 border-b border-[#2e453a]/50">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="rem-title-input" className="text-xs font-semibold text-[#e3ece8]">
                    Título del recordatorio
                  </label>
                  <input
                    id="rem-title-input"
                    data-testid="rem-title-input"
                    type="text"
                    value={remTitle}
                    onChange={(e) => setRemTitle(e.target.value)}
                    placeholder="Ej. Subir facturas del mercado"
                    className="w-full bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-3 py-2 text-sm text-white placeholder:text-[#98aba2]/55 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="rem-msg-input" className="text-xs font-semibold text-[#e3ece8]">
                    Mensaje (opcional)
                  </label>
                  <input
                    id="rem-msg-input"
                    type="text"
                    value={remMessage}
                    onChange={(e) => setRemMessage(e.target.value)}
                    placeholder="Ej. Revisar recibos de la semana"
                    className="w-full bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-3 py-2 text-sm text-white placeholder:text-[#98aba2]/55 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                <div className="space-y-1">
                  <label htmlFor="rem-freq-select" className="block text-xs font-semibold text-[#98aba2]">
                    Frecuencia
                  </label>
                  <select
                    id="rem-freq-select"
                    data-testid="rem-freq-select"
                    value={remFrequency}
                    onChange={(e) => setRemFrequency(e.target.value as ReminderFrequency)}
                    className="w-full h-9 bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-2.5 text-xs text-white focus:outline-none"
                  >
                    <option value="Diario">Diario</option>
                    <option value="Semanal">Semanal</option>
                    <option value="Una vez">Una vez</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="rem-time-input" className="block text-xs font-semibold text-[#98aba2]">
                    Hora
                  </label>
                  <input
                    id="rem-time-input"
                    data-testid="rem-time-input"
                    type="time"
                    value={remTime}
                    onChange={(e) => setRemTime(e.target.value)}
                    className="w-full h-9 bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-2.5 text-xs font-mono tabular-nums text-white focus:outline-none"
                  />
                </div>

                {remFrequency === 'Semanal' ? (
                  <div className="space-y-1">
                    <label htmlFor="rem-day-select" className="block text-xs font-semibold text-[#98aba2]">
                      Día
                    </label>
                    <select
                      id="rem-day-select"
                      value={remWeekday}
                      onChange={(e) => setRemWeekday(Number(e.target.value))}
                      className="w-full h-9 bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-2.5 text-xs text-white focus:outline-none"
                    >
                      {WEEKDAYS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : remFrequency === 'Una vez' ? (
                  <div className="space-y-1">
                    <label htmlFor="rem-date-input" className="block text-xs font-semibold text-[#98aba2]">
                      Fecha
                    </label>
                    <input
                      id="rem-date-input"
                      type="date"
                      value={remDate}
                      onChange={(e) => setRemDate(e.target.value)}
                      className="w-full h-9 bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-2.5 text-xs font-mono tabular-nums text-white focus:outline-none"
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <span className="block text-xs font-semibold text-[#98aba2]">Repetición</span>
                    <div className="h-9 px-2.5 flex items-center text-xs text-[#98aba2] bg-[#0f1412]/60 border border-[#2e453a]/60 rounded-lg truncate">
                      Todos los días
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <label htmlFor="rem-tab-select" className="block text-xs font-semibold text-[#98aba2]">
                    Abrir módulo
                  </label>
                  <select
                    id="rem-tab-select"
                    value={remTargetTab}
                    onChange={(e) => setRemTargetTab(e.target.value as TabId)}
                    className="w-full h-9 bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-2.5 text-xs text-white focus:outline-none"
                  >
                    {MODULE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {remError && (
                <p role="alert" className="text-xs text-red-300">
                  {remError}
                </p>
              )}

              <button
                type="submit"
                data-testid="add-reminder-btn"
                className="min-h-[40px] px-4 py-2 bg-[#2e453a] hover:bg-[#3a5749] text-white border border-[#bfdd31]/30 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#bfdd31]" />
                Agregar recordatorio
              </button>
            </form>

            {settings.customReminders.length === 0 ? (
              <div className="p-5 text-xs text-[#98aba2]">
                Aún no tienes recordatorios personalizados. Crea uno arriba para recibir avisos en
                el horario que prefieras.
              </div>
            ) : (
              <div className="divide-y divide-[#2e453a]/50">
                {settings.customReminders.map((rem) => {
                  const weekdayName =
                    rem.frequency === 'Semanal'
                      ? WEEKDAYS.find((d) => d.value === rem.dayOfWeek)?.label || 'Lunes'
                      : null;
                  const targetLabel =
                    MODULE_OPTIONS.find((m) => m.value === rem.targetTab)?.label || rem.targetTab;
                  return (
                    <div
                      key={rem.id}
                      data-testid="custom-reminder-row"
                      className="p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <span className="block text-sm font-bold text-[#e3ece8] truncate">
                          {rem.title}
                        </span>
                        {rem.message && (
                          <span className="block text-xs text-[#98aba2] truncate">
                            {rem.message}
                          </span>
                        )}
                        <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#98aba2] font-mono tabular-nums">
                          <span>{rem.frequency}</span>
                          {weekdayName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{weekdayName}</span>
                            </>
                          )}
                          {rem.frequency === 'Una vez' && rem.date && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{rem.date}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="text-[#bfdd31]">{rem.time}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans">{targetLabel}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <ToggleSwitch
                          checked={rem.enabled}
                          onChange={(enabled) => handleToggleReminder(rem.id, enabled)}
                          label={`Activar o pausar recordatorio ${rem.title}`}
                        />
                        <button
                          type="button"
                          onClick={() => handleDeleteReminder(rem.id)}
                          aria-label={`Eliminar recordatorio ${rem.title}`}
                          className="p-2 text-[#98aba2] hover:text-red-300 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Live Evaluated Alerts & Delivery History */}
        <div className="lg:col-span-5 space-y-6">
          {/* Active Alerts Preview */}
          <section className="bg-[#17201c] border border-[#2e453a] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#2e453a]/60 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-white">
                  Alertas activas ahora ({liveAlerts.length})
                </h3>
                <p className="text-xs text-[#98aba2] mt-0.5">
                  Calculadas en vivo según tus reglas actuales.
                </p>
              </div>
              {liveAlerts.length > 0 && (
                <button
                  type="button"
                  data-testid="notif-send-all-btn"
                  disabled={sendingAll || !settings.enabled}
                  onClick={() => void handleSendAllClick()}
                  className="px-3 py-1.5 rounded-lg bg-[#bfdd31] hover:bg-[#cde847] disabled:opacity-50 text-[#0f1412] text-xs font-extrabold whitespace-nowrap cursor-pointer"
                >
                  {sendingAll ? 'Enviando...' : 'Enviar ahora'}
                </button>
              )}
            </div>

            {!settings.enabled ? (
              <div className="p-6 text-center space-y-2">
                <BellOff className="w-6 h-6 text-[#98aba2] mx-auto" />
                <p className="text-xs text-[#98aba2]">
                  Las notificaciones están pausadas. Activa el interruptor principal arriba para
                  recibir avisos.
                </p>
              </div>
            ) : liveAlerts.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <CheckCircle2 className="w-6 h-6 text-[#bfdd31] mx-auto" />
                <p className="text-sm font-bold text-white">Todo bajo control</p>
                <p className="text-xs text-[#98aba2]">
                  Ningún presupuesto, deuda o meta supera tus umbrales de alerta en este momento.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#2e453a]/50">
                {liveAlerts.map((alert) => {
                  const SeverityIcon =
                    alert.severity === 'critical'
                      ? AlertTriangle
                      : alert.severity === 'success'
                      ? CheckCircle2
                      : alert.severity === 'warning'
                      ? Clock
                      : Info;
                  const severityTextClass =
                    alert.severity === 'critical'
                      ? 'text-red-300'
                      : alert.severity === 'warning'
                      ? 'text-[#d9a324]'
                      : alert.severity === 'success'
                      ? 'text-[#bfdd31]'
                      : 'text-sky-300';

                  return (
                    <div key={alert.id} className="p-4 space-y-2">
                      <div className="flex items-start gap-2.5">
                        <SeverityIcon className={`w-4 h-4 shrink-0 mt-0.5 ${severityTextClass}`} />
                        <div className="min-w-0 flex-1">
                          <span className="block text-xs font-bold text-white">
                            {alert.title}
                          </span>
                          <p className="text-xs text-[#98aba2] mt-0.5 leading-relaxed">
                            {alert.body}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2 pl-6">
                        <button
                          type="button"
                          onClick={() => void onSendSingleAlert(alert)}
                          className="px-2.5 py-1 rounded-md bg-[#0f1412] hover:bg-[#2e453a]/50 border border-[#2e453a] text-[11px] font-semibold text-[#e3ece8] transition-colors cursor-pointer"
                        >
                          Enviar aviso
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate(alert.targetTab)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-bold text-[#bfdd31] hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          Abrir módulo
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Delivery History */}
          <section className="bg-[#17201c] border border-[#2e453a] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#2e453a]/60 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-white">
                  Historial enviado ({history.length})
                </h3>
                <p className="text-xs text-[#98aba2] mt-0.5">
                  {unreadCount > 0 ? `${unreadCount} sin leer` : 'Todas al día'}
                </p>
              </div>
              {history.length > 0 && (
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={onMarkAllRead}
                      className="text-xs font-semibold text-[#bfdd31] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Leídas
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClearHistory}
                    className="text-xs font-semibold text-[#98aba2] hover:text-red-300 cursor-pointer"
                  >
                    Limpiar
                  </button>
                </div>
              )}
            </div>

            {history.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#98aba2]">
                Todavía no se ha enviado ninguna notificación. Pulsa{' '}
                <strong className="text-[#e3ece8]">Probar notificación</strong> para verificar cómo
                llega en tu dispositivo.
              </div>
            ) : (
              <div className="divide-y divide-[#2e453a]/50 max-h-[380px] overflow-y-auto">
                {history.map((item) => (
                  <div
                    key={item.id}
                    data-testid="notif-history-item"
                    className="p-4 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <span className="block text-xs font-bold text-white">
                        {item.title}
                      </span>
                      <p className="text-xs text-[#98aba2] leading-relaxed">{item.body}</p>
                      <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#98aba2]">
                        <span className="font-mono tabular-nums">
                          {formatHistoryTimestamp(item.timestamp)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            item.deliveredVia === 'os'
                              ? 'text-[#bfdd31] font-semibold'
                              : 'text-[#e3ece8]'
                          }
                        >
                          {item.deliveredVia === 'os' ? 'Notificación del sistema' : 'Aviso en app'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.targetTab)}
                      aria-label={`Ir al módulo de ${item.title}`}
                      className="p-1.5 text-[#98aba2] hover:text-[#bfdd31] rounded-lg shrink-0 cursor-pointer"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
