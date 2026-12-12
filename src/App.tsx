import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Menu,
  Zap,
  FileSpreadsheet,
  WifiOff,
  Layers,
  Loader2,
  HardDrive,
  AlertTriangle,
  RotateCcw,
  LogOut,
  Cloud,
  Bell,
} from 'lucide-react';
import type {
  ActivoItem,
  AppData,
  AutofillTemplate,
  DataModuleKey,
  ObjetivoItem,
  PasivoItem,
  PatrimonioItem,
  PresupuestoItem,
  TabId,
  ToastMessage,
  TradingItem,
} from './types/finance';
import { ACTIVE_TAB_KEY, createEmptyData } from './utils/storage';
import {
  DEFAULT_TEMPLATES,
  createUid,
  currentMonthISO,
  generateModuleRecords,
  todayISO,
} from './utils/autofill';
import { calculateRule503020, evaluateBudgetStatus } from './utils/calculations';
import {
  exportAllToExcel,
  exportSinglePasivoToExcel,
  mergeExcelRowsIntoAppData,
  parseExcelFileToRows,
} from './utils/excel';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { trackEvent } from './firebase';
import { useFirebase } from './contexts/FirebaseContext';
import {
  batchCreateRecordsInDb,
  clearProfileRecordsInDb,
  deleteRecordInDb,
  deleteTemplateInDb,
  importAppDataIntoProfile,
  saveRecordInDb,
  saveTemplateInDb,
  subscribeProfileRecords,
  subscribeProfileTemplates,
  togglePasivoPaidInDb,
  updateBudgetSpentInDb,
} from './services/firestoreService';
import {
  batchAddLocalRecords,
  clearLocalMigrationData,
  clearLocalProfileRecords,
  collectLocalDataForCloudImport,
  countLocalBrowserRecords,
  deleteLocalRecord,
  deleteLocalTemplate,
  loadLocalProfileRecords,
  loadLocalProfileTemplates,
  saveLocalRecord,
  saveLocalTemplate,
  toggleLocalPasivoPaid,
  updateLocalBudgetSpent,
} from './services/localWorkspaceService';
import type { AnyFinanceRecord } from './utils/firestoreMapper';
import type { ReceiptApplyPlan } from './types/ai';
import { AuthScreen } from './components/AuthScreen';
import { ProfileManagerModal } from './components/ProfileManagerModal';
import { Sidebar } from './components/Sidebar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { DashboardView } from './components/DashboardView';
import { AiAssistantView } from './components/AiAssistantView';
import { PresupuestosView } from './components/PresupuestosView';
import {
  ActivosView,
  ObjetivosView,
  PasivosView,
  PatrimoniosView,
  TradingView,
} from './components/FinanceTableViews';
import { EconomiaView } from './components/EconomiaView';
import { AutorellenadoView } from './components/AutorellenadoView';
import { NotificationsView } from './components/NotificationsView';
import { RecordModal } from './components/RecordModal';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { ExcelModal } from './components/ExcelModal';
import { BananaMascot } from './components/BananaMascot';
import { ToastContainer } from './components/ToastContainer';
import type {
  EvaluatedAlert,
  NotificationHistoryItem,
  NotificationSettings,
} from './types/notifications';
import {
  createDefaultNotificationSettings,
  evaluateDailyDigest,
  evaluateDueCustomReminders,
  evaluateFinancialAlerts,
  isWithinQuietHours,
} from './utils/notifications';
import {
  clearSentDedupeKeys,
  detectDeviceCapabilities,
  dispatchSystemNotification,
  loadNotificationHistory,
  loadNotificationSettings,
  loadSentDedupeKeys,
  markDedupeKeySent,
  requestOsNotificationPermission,
  saveNotificationHistory,
  saveNotificationSettings,
  type DeviceNotificationCapabilities,
} from './services/notificationService';

const BANANA_DELETE_QUOTES = [
  'Vaya, eliminando pruebas de tus malas decisiones...',
  '¿Te dio miedo ver el tamaño real de esa deuda?',
  'Si lo borramos, mágicamente deja de existir, ¿verdad?',
  'Un número menos, un dolor de cabeza menos...',
  'Adelante, destruye la evidencia. Yo no diré nada.',
];

const VALID_TABS: TabId[] = [
  'dashboard',
  'asistente',
  'presupuestos',
  'activos',
  'pasivos',
  'patrimonios',
  'trading',
  'objetivos',
  'economia',
  'autorellenado',
  'notificaciones',
];

const TAB_META: Record<TabId, { title: string; desc: string }> = {
  dashboard: {
    title: 'Dashboard Analítico',
    desc: 'Resumen consolidado de patrimonio, presupuestos, flujo y vencimientos.',
  },
  asistente: {
    title: 'Asistente IA Financiero',
    desc: 'Escaneo de facturas de mercado para presupuestos y estructuración de proyectos de inversión.',
  },
  presupuestos: {
    title: 'Presupuestos Mensuales',
    desc: 'Control de límites por categoría, gastos reales y regla 50 / 30 / 20.',
  },
  activos: {
    title: 'Activos (Ingresos)',
    desc: 'Flujos de capital, honorarios, salarios e ingresos devengados.',
  },
  pasivos: {
    title: 'Pasivos (Deudas)',
    desc: 'Amortizaciones, tasas de interés acumulado y fechas límite.',
  },
  patrimonios: {
    title: 'Patrimonios (Bienes)',
    desc: 'Propiedades, vehículos, activos fijos y cálculo de plusvalía.',
  },
  trading: {
    title: 'Trading e Inversiones',
    desc: 'Posiciones activas, retorno sobre inversión (ROI) y nivel de riesgo.',
  },
  objetivos: {
    title: 'Objetivos Financieros',
    desc: 'Metas de ahorro e inversión con proyección mensual.',
  },
  economia: {
    title: 'Economía y Simuladores',
    desc: 'Interés compuesto, amortización de créditos, inflación y regla 50 / 30 / 20.',
  },
  autorellenado: {
    title: 'Motor de Autorellenado',
    desc: 'Plantillas personalizables para simular escenarios financieros.',
  },
  notificaciones: {
    title: 'Centro de Notificaciones',
    desc: 'Alertas configurables para PC y celular, horario silencioso y recordatorios.',
  },
};

function resolveInitialTab(): TabId {
  const hash = window.location.hash.replace('#', '') as TabId;
  if (VALID_TABS.includes(hash)) return hash;
  try {
    const saved = localStorage.getItem(ACTIVE_TAB_KEY) as TabId;
    if (VALID_TABS.includes(saved)) return saved;
  } catch {
    // Ignore storage error
  }
  return 'dashboard';
}

export default function App() {
  const isOnline = useOnlineStatus();
  const {
    user,
    storageMode,
    authReady,
    authStage,
    initializingAccount,
    signingIn,
    authError,
    bootstrapError,
    userAccount,
    profiles,
    activeProfile,
    signInWithGoogle,
    enterLocalMode,
    retryAccountSetup,
    signOutUser,
    switchProfile,
    createProfile,
    updateProfile,
    updateProfileBananaNotes,
    deleteProfile,
  } = useFirebase();

  const [data, setData] = useState<AppData>(() => createEmptyData());
  const [loadingProfileData, setLoadingProfileData] = useState(false);
  const [templates, setTemplates] = useState<AutofillTemplate[]>(() =>
    DEFAULT_TEMPLATES.map((t) => ({ ...t }))
  );
  const [activeTemplateId, setActiveTemplateId] = useState<string>(DEFAULT_TEMPLATES[0].id);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>(() => resolveInitialTab());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileManagerOpen, setProfileManagerOpen] = useState(false);
  const [hasLocalLegacyData, setHasLocalLegacyData] = useState(() => countLocalBrowserRecords() > 0);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [recordModal, setRecordModal] = useState<{
    open: boolean;
    moduleKey: DataModuleKey;
    editingId: string | null;
  }>({ open: false, moduleKey: 'presupuestos', editingId: null });

  const [deleteDialog, setDeleteDialog] = useState<{
    open: boolean;
    mode: 'record' | 'reset' | 'template';
    moduleKey?: DataModuleKey;
    id?: string;
    quote: string;
  }>({ open: false, mode: 'record', quote: BANANA_DELETE_QUOTES[0] });

  const [excelModalOpen, setExcelModalOpen] = useState(false);

  const notify = useCallback((message: string, type: ToastMessage['type'] = 'success') => {
    const id = createUid('toast');
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Show auth errors as toast when linking Google from inside Local Mode
  useEffect(() => {
    if (storageMode === 'local' && authError) {
      notify(authError, 'error');
    }
  }, [storageMode, authError, notify]);

  // Refresh local-import banner availability when entering Cloud mode
  useEffect(() => {
    if (storageMode === 'cloud') {
      setHasLocalLegacyData(countLocalBrowserRecords() > 0);
    }
  }, [storageMode]);

  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(
    () => createDefaultNotificationSettings()
  );
  const [notificationHistory, setNotificationHistory] = useState<NotificationHistoryItem[]>([]);
  const [deviceNotifCaps, setDeviceNotifCaps] = useState<DeviceNotificationCapabilities>(() =>
    detectDeviceCapabilities()
  );

  const userUid = user?.uid ?? '';
  const activeProfileId = activeProfile?.id ?? '';

  // Load / subscribe records & templates depending on storageMode (cloud vs local)
  useEffect(() => {
    if (!authReady || storageMode === 'none' || !activeProfileId) {
      setData(createEmptyData());
      setLoadingProfileData(false);
      setSyncWarning(null);
      return;
    }

    if (storageMode === 'local') {
      setSyncWarning(null);
      setLoadingProfileData(false);
      setData(loadLocalProfileRecords(activeProfileId));
      const localTemplates = loadLocalProfileTemplates(activeProfileId);
      setTemplates(localTemplates);
      setActiveTemplateId((prev) =>
        localTemplates.some((t) => t.id === prev) ? prev : localTemplates[0].id
      );
      return;
    }

    if (!userUid) return;

    let settled = false;
    setLoadingProfileData(true);
    setSyncWarning(null);

    const safetyTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        setLoadingProfileData(false);
      }
    }, 6000);

    const unsubRecords = subscribeProfileRecords(
      userUid,
      activeProfileId,
      (nextData) => {
        settled = true;
        window.clearTimeout(safetyTimer);
        setData(nextData);
        setLoadingProfileData(false);
        setSyncWarning(null);
      },
      (err) => {
        settled = true;
        window.clearTimeout(safetyTimer);
        setLoadingProfileData(false);
        console.error('Records subscription error:', err);
        setSyncWarning(
          'No se pudieron sincronizar los registros en tiempo real. Puedes reintentar o usar modo navegador.'
        );
      }
    );

    const unsubTemplates = subscribeProfileTemplates(
      userUid,
      activeProfileId,
      (nextTemplates) => {
        const usable =
          nextTemplates.length > 0 ? nextTemplates : DEFAULT_TEMPLATES.map((t) => ({ ...t }));
        setTemplates(usable);
        setActiveTemplateId((prev) => (usable.some((t) => t.id === prev) ? prev : usable[0].id));
      },
      (err) => {
        console.error('Templates subscription error:', err);
      }
    );

    return () => {
      window.clearTimeout(safetyTimer);
      unsubRecords();
      unsubTemplates();
    };
  }, [authReady, storageMode, userUid, activeProfileId]);

  const handleSelectTab = useCallback((tab: TabId) => {
    setActiveTab(tab);
    setDrawerOpen(false);
    try {
      localStorage.setItem(ACTIVE_TAB_KEY, tab);
      if (window.location.hash !== `#${tab}`) {
        window.history.replaceState(null, '', `#${tab}`);
      }
    } catch {
      // Ignore history/storage error
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Load notification settings & history per active profile
  useEffect(() => {
    if (!activeProfileId) return;
    setNotificationSettings(loadNotificationSettings(activeProfileId));
    setNotificationHistory(loadNotificationHistory(activeProfileId));
    setDeviceNotifCaps(detectDeviceCapabilities());
  }, [activeProfileId]);

  // Listen for Service Worker notification clicks & visibility permission changes
  useEffect(() => {
    const refreshCaps = () => setDeviceNotifCaps(detectDeviceCapabilities());
    const handleSwMessage = (event: MessageEvent) => {
      const payload = event.data as { type?: string; tab?: string } | null;
      if (payload?.type === 'ZAI_NAVIGATE_TAB' && VALID_TABS.includes(payload.tab as TabId)) {
        handleSelectTab(payload.tab as TabId);
      }
    };
    window.addEventListener('focus', refreshCaps);
    document.addEventListener('visibilitychange', refreshCaps);
    if ('serviceWorker' in navigator && navigator.serviceWorker) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }
    return () => {
      window.removeEventListener('focus', refreshCaps);
      document.removeEventListener('visibilitychange', refreshCaps);
      if ('serviceWorker' in navigator && navigator.serviceWorker) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, [handleSelectTab]);

  const handleUpdateNotificationSettings = useCallback(
    (next: NotificationSettings) => {
      const saved = activeProfileId ? saveNotificationSettings(activeProfileId, next) : next;
      setNotificationSettings(saved);
      trackEvent('elemento_modificado', { modulo: 'notificaciones' });
    },
    [activeProfileId]
  );

  const appendHistoryItems = useCallback(
    (items: NotificationHistoryItem[]) => {
      if (items.length === 0 || !activeProfileId) return;
      setNotificationHistory((prev) =>
        saveNotificationHistory(activeProfileId, [...items, ...prev])
      );
    },
    [activeProfileId]
  );

  const activeAlertCount = useMemo(() => {
    if (!activeProfile || !notificationSettings.enabled) return 0;
    return evaluateFinancialAlerts(
      data,
      notificationSettings,
      activeProfile.currencySymbol || '$'
    ).length;
  }, [activeProfile, data, notificationSettings]);

  // Periodic + data-driven scheduler for PC & mobile notifications
  useEffect(() => {
    if (!activeProfile || !activeProfileId || loadingProfileData) return;
    if (!notificationSettings.enabled) return;

    const runEvaluation = async () => {
      const now = new Date();
      if (isWithinQuietHours(notificationSettings, now)) return;

      const sentKeys = loadSentDedupeKeys(activeProfileId);
      const sym = activeProfile.currencySymbol || '$';

      const financialAlerts = evaluateFinancialAlerts(data, notificationSettings, sym, now);
      const customDue = evaluateDueCustomReminders(notificationSettings.customReminders, now);
      const digest = evaluateDailyDigest(data, notificationSettings, sym, activeProfile.name, now);

      const candidates: EvaluatedAlert[] = [
        ...customDue,
        ...(digest ? [digest] : []),
        ...(notificationSettings.notifyOnChanges ? financialAlerts : []),
      ];

      const toSend = candidates.filter((c) => !sentKeys[c.dedupeKey]).slice(0, 3);
      if (toSend.length === 0) return;

      const recorded: NotificationHistoryItem[] = [];
      let updatedReminders = notificationSettings.customReminders;
      let reminderTouched = false;

      for (const alert of toSend) {
        markDedupeKeySent(activeProfileId, alert.dedupeKey);
        const res = await dispatchSystemNotification(alert, notificationSettings, handleSelectTab);
        recorded.push(res.historyItem);
        if (alert.category === 'recordatorio') {
          const remId = alert.id.replace(/^rem-/, '');
          updatedReminders = updatedReminders.map((r) =>
            r.id === remId ? { ...r, lastTriggeredKey: alert.dedupeKey } : r
          );
          reminderTouched = true;
        }
      }

      if (recorded.length > 0) {
        appendHistoryItems(recorded);
      }
      if (reminderTouched) {
        const nextSettings = saveNotificationSettings(activeProfileId, {
          ...notificationSettings,
          customReminders: updatedReminders,
        });
        setNotificationSettings(nextSettings);
      }
    };

    const initialTimer = window.setTimeout(() => {
      void runEvaluation();
    }, 2500);
    const intervalId = window.setInterval(() => {
      void runEvaluation();
    }, 60_000);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [
    activeProfile,
    activeProfileId,
    loadingProfileData,
    data,
    notificationSettings,
    appendHistoryItems,
    handleSelectTab,
  ]);

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.replace('#', '') as TabId;
      if (VALID_TABS.includes(hash)) setActiveTab(hash);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === activeTemplateId) || templates[0],
    [templates, activeTemplateId]
  );

  // 1. Auth & Cloud account initialization loader (with explicit stage feedback, never blank)
  if (!authReady || (storageMode === 'cloud' && initializingAccount && !activeProfile)) {
    const stageLabel =
      authStage === 'loading_profiles'
        ? 'Enlazado con Google · Cargando tus perfiles y datos...'
        : authStage === 'verifying_account'
          ? 'Verificando tu cuenta de Google...'
          : 'Verificando sesión...';

    return (
      <div className="min-h-[100dvh] bg-[#0f1412] text-[#e3ece8] flex flex-col items-center justify-center p-6 gap-5">
        <div className="w-14 h-14 flex items-center justify-center bg-[#17201c] rounded-2xl border border-[#2e453a] shadow-lg">
          <span
            className="text-3xl font-extrabold text-[#d9a324] select-none leading-none"
            style={{ fontFamily: 'var(--font-kanji)' }}
          >
            財
          </span>
        </div>
        <div className="flex items-center gap-2.5 text-sm text-[#98aba2] text-center">
          <Loader2 className="w-4 h-4 animate-spin text-[#bfdd31] shrink-0" />
          <span>{stageLabel}</span>
        </div>
        <button
          type="button"
          data-testid="loader-local-fallback-btn"
          onClick={enterLocalMode}
          className="mt-1 px-4 py-2 rounded-lg bg-[#17201c] hover:bg-[#2e453a]/60 border border-[#2e453a] text-xs font-semibold text-[#e3ece8] inline-flex items-center gap-2 transition-colors"
        >
          <HardDrive className="w-3.5 h-3.5 text-[#bfdd31]" />
          Continuar sin esperar (guardar en navegador)
        </button>
      </div>
    );
  }

  // 2. Entry Screen when neither Google account nor Local Browser mode is active
  if (storageMode === 'none') {
    return (
      <>
        <AuthScreen />
        <BananaMascot isAuthenticated={false} />
      </>
    );
  }

  // 3. Recovery View if Cloud account linked but Firestore bootstrap failed/empty
  if (!activeProfile) {
    return (
      <div className="min-h-[100dvh] bg-[#0f1412] text-[#e3ece8] flex items-center justify-center p-6">
        <div
          role="alert"
          className="w-full max-w-md bg-[#17201c] border border-[#2e453a] rounded-2xl p-6 sm:p-7 space-y-5 shadow-2xl"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#d9a324]/15 border border-[#d9a324]/35 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-[#d9a324]" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-white">
                No se pudo cargar tu perfil en la nube
              </h1>
              <p className="text-xs sm:text-sm text-[#98aba2] mt-1 leading-relaxed">
                {bootstrapError ||
                  'Tu cuenta de Google está activa, pero no se recibió respuesta de los perfiles.'}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={retryAccountSetup}
              className="w-full px-4 py-2.5 bg-[#bfdd31] hover:bg-[#cde847] text-[#0f1412] rounded-lg text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reintentar sincronización
            </button>
            <button
              type="button"
              onClick={enterLocalMode}
              className="w-full px-4 py-2.5 bg-[#2e453a]/60 hover:bg-[#2e453a] text-white border border-[#2e453a] rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <HardDrive className="w-4 h-4 text-[#bfdd31]" />
              Continuar guardando en este navegador
            </button>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="w-full px-4 py-2 bg-[#0f1412] hover:bg-[#2e453a]/30 text-[#98aba2] hover:text-white border border-[#2e453a]/60 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Volver a pantalla de inicio
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isCloud = storageMode === 'cloud' && Boolean(userUid);
  const uid = userUid;
  const profileId = activeProfile.id;

  const openNewRecord = (moduleKey: DataModuleKey) =>
    setRecordModal({ open: true, moduleKey, editingId: null });

  const openEditRecord = (moduleKey: DataModuleKey, id: string) =>
    setRecordModal({ open: true, moduleKey, editingId: id });

  const handleSaveRecord = (
    moduleKey: DataModuleKey,
    record:
      | PresupuestoItem
      | ActivoItem
      | PasivoItem
      | PatrimonioItem
      | TradingItem
      | ObjetivoItem,
    isEdit: boolean
  ) => {
    setRecordModal((prev) => ({ ...prev, open: false }));

    if (!isCloud) {
      const next = saveLocalRecord(profileId, moduleKey, record, isEdit);
      setData(next);
      trackEvent(isEdit ? 'elemento_modificado' : 'elemento_creado', {
        modulo: moduleKey,
        modo: 'local',
      });
      notify(
        isEdit ? 'Registro actualizado en el navegador' : 'Registro guardado en el navegador',
        'success'
      );
      return;
    }

    void saveRecordInDb(uid, profileId, moduleKey, record, isEdit)
      .then(() => {
        trackEvent(isEdit ? 'elemento_modificado' : 'elemento_creado', {
          modulo: moduleKey,
          modo: 'cloud',
        });
        notify(
          isEdit ? 'Registro actualizado en la nube' : 'Registro guardado en el perfil',
          'success'
        );
      })
      .catch(() => {
        notify('No se pudo guardar el registro en la nube.', 'error');
      });
  };

  const requestDeleteRecord = (moduleKey: DataModuleKey, id: string) => {
    setDeleteDialog({
      open: true,
      mode: 'record',
      moduleKey,
      id,
      quote: BANANA_DELETE_QUOTES[Math.floor(Math.random() * BANANA_DELETE_QUOTES.length)],
    });
  };

  const requestResetAll = () => {
    setDeleteDialog({
      open: true,
      mode: 'reset',
      quote: '¿Limpiar todos los registros de este perfil? Valiente decisión...',
    });
  };

  const handleConfirmDelete = () => {
    const current = deleteDialog;
    setDeleteDialog((prev) => ({ ...prev, open: false }));

    if (!isCloud) {
      if (current.mode === 'record' && current.moduleKey && current.id) {
        setData(deleteLocalRecord(profileId, current.moduleKey, current.id));
        notify('Registro eliminado', 'success');
      } else if (current.mode === 'reset') {
        setData(clearLocalProfileRecords(profileId));
        notify(`Registros del perfil "${activeProfile.name}" eliminados.`, 'info');
      } else if (current.mode === 'template' && current.id) {
        const nextTemplates = deleteLocalTemplate(profileId, current.id);
        setTemplates(nextTemplates);
        setActiveTemplateId(nextTemplates[0].id);
        notify('Plantilla eliminada', 'info');
      }
      return;
    }

    if (current.mode === 'record' && current.id) {
      void deleteRecordInDb(uid, profileId, current.id)
        .then(() => notify('Registro eliminado', 'success'))
        .catch(() => notify('No se pudo eliminar el registro.', 'error'));
    } else if (current.mode === 'reset') {
      void clearProfileRecordsInDb(uid, profileId)
        .then(() => notify(`Registros del perfil "${activeProfile.name}" eliminados.`, 'info'))
        .catch(() => notify('No se pudieron limpiar los registros del perfil.', 'error'));
    } else if (current.mode === 'template' && current.id) {
      void deleteTemplateInDb(uid, profileId, current.id)
        .then(() => notify('Plantilla eliminada', 'info'))
        .catch(() => notify('No se pudo eliminar la plantilla.', 'error'));
    }
  };

  const handleLogBudgetExpense = (id: string, addedAmount: number) => {
    const target = data.presupuestos.find((item) => item.id === id);
    if (!target) return;
    const nextSpent = Math.round((target.montoGastado + addedAmount) * 100) / 100;
    const { estado } = evaluateBudgetStatus(target.montoAsignado, nextSpent);

    if (!isCloud) {
      setData(updateLocalBudgetSpent(profileId, id, nextSpent, estado));
      trackEvent('elemento_modificado', {
        modulo: 'presupuestos',
        accion: 'registrar_gasto',
        modo: 'local',
      });
      notify('Gasto aplicado al presupuesto', 'success');
      return;
    }

    void updateBudgetSpentInDb(uid, profileId, id, nextSpent, estado)
      .then(() => {
        trackEvent('elemento_modificado', {
          modulo: 'presupuestos',
          accion: 'registrar_gasto',
          modo: 'cloud',
        });
        notify('Gasto aplicado al presupuesto', 'success');
      })
      .catch(() => notify('No se pudo actualizar el presupuesto.', 'error'));
  };

  const handleTogglePasivoPaid = (id: string, checked: boolean) => {
    const target = data.pasivos.find((item) => item.id === id);
    if (!target) return;

    if (!isCloud) {
      setData(toggleLocalPasivoPaid(profileId, id, checked, todayISO()));
      trackEvent('elemento_modificado', {
        modulo: 'pasivos',
        accion: checked ? 'marcar_pagado' : 'marcar_activo',
        modo: 'local',
      });
      notify(`Pasivo marcado como ${checked ? 'Pagado' : 'Activo'}`, 'success');
      return;
    }

    void togglePasivoPaidInDb(uid, profileId, target, checked, todayISO())
      .then(() => {
        trackEvent('elemento_modificado', {
          modulo: 'pasivos',
          accion: checked ? 'marcar_pagado' : 'marcar_activo',
          modo: 'cloud',
        });
        notify(`Pasivo marcado como ${checked ? 'Pagado' : 'Activo'}`, 'success');
      })
      .catch(() => notify('No se pudo actualizar el pasivo.', 'error'));
  };

  const handleAutofillModule = (moduleKey: DataModuleKey) => {
    const generated = generateModuleRecords(moduleKey, activeTemplate, todayISO(), todayISO());
    const entries = generated.map((item) => ({
      module: moduleKey,
      item: item as AnyFinanceRecord,
    }));

    if (!isCloud) {
      setData(batchAddLocalRecords(profileId, entries));
      trackEvent('elemento_creado', {
        modulo: moduleKey,
        accion: 'autorellenar',
        cantidad: entries.length,
        modo: 'local',
      });
      notify(`${generated.length} registros generados en ${moduleKey}`, 'success');
      return;
    }

    void batchCreateRecordsInDb(uid, profileId, entries)
      .then(() => {
        trackEvent('elemento_creado', {
          modulo: moduleKey,
          accion: 'autorellenar',
          cantidad: entries.length,
          modo: 'cloud',
        });
        notify(`${generated.length} registros generados en ${moduleKey}`, 'success');
      })
      .catch(() => notify('No se pudieron generar los registros.', 'error'));
  };

  const handleExecuteTemplateFill = (
    template: AutofillTemplate,
    modules: DataModuleKey[],
    startDate: string,
    endDate: string
  ) => {
    if (modules.length === 0) {
      notify('Selecciona al menos un módulo para generar datos.', 'error');
      return;
    }
    const entries: Array<{ module: DataModuleKey; item: AnyFinanceRecord }> = [];
    modules.forEach((mod) => {
      const recs = generateModuleRecords(mod, template, startDate, endDate);
      recs.forEach((item) => entries.push({ module: mod, item: item as AnyFinanceRecord }));
    });

    if (!isCloud) {
      setData(batchAddLocalRecords(profileId, entries));
      notify(`Plantilla "${template.name}" inyectada: ${entries.length} registros`, 'success');
      return;
    }

    void batchCreateRecordsInDb(uid, profileId, entries)
      .then(() =>
        notify(`Plantilla "${template.name}" inyectada: ${entries.length} registros`, 'success')
      )
      .catch(() => notify('Error al inyectar registros de la plantilla.', 'error'));
  };

  const handleApplyRule503020ToBudgets = (monthlyIncome: number) => {
    if (monthlyIncome <= 0) {
      notify('Ingresa un ingreso mensual mayor a 0.', 'error');
      return;
    }
    const split = calculateRule503020(monthlyIncome);
    const mes = currentMonthISO();
    const fecha = `${mes}-01`;
    const sym = activeProfile.currencySymbol || '$';
    const newBudgets: PresupuestoItem[] = [
      {
        id: createUid('pre'),
        fecha,
        categoria: 'Necesidades Básicas (50%)',
        grupo: 'Necesidades',
        mes,
        montoAsignado: split.necesidades,
        montoGastado: 0,
        frecuencia: 'Mensual',
        estado: 'En Control',
        notas: `Calculado sobre ingreso mensual de ${sym}${monthlyIncome.toLocaleString('es-ES')}`,
      },
      {
        id: createUid('pre'),
        fecha,
        categoria: 'Estilo de Vida y Deseos (30%)',
        grupo: 'Deseos',
        mes,
        montoAsignado: split.deseos,
        montoGastado: 0,
        frecuencia: 'Mensual',
        estado: 'En Control',
        notas: `Calculado sobre ingreso mensual de ${sym}${monthlyIncome.toLocaleString('es-ES')}`,
      },
      {
        id: createUid('pre'),
        fecha,
        categoria: 'Ahorro e Inversión (20%)',
        grupo: 'Ahorro e Inversión',
        mes,
        montoAsignado: split.ahorroInversion,
        montoGastado: 0,
        frecuencia: 'Mensual',
        estado: 'En Control',
        notas: `Calculado sobre ingreso mensual de ${sym}${monthlyIncome.toLocaleString('es-ES')}`,
      },
    ];
    const entries = newBudgets.map((item) => ({ module: 'presupuestos' as const, item }));

    if (!isCloud) {
      setData(batchAddLocalRecords(profileId, entries));
      notify('Regla 50 / 30 / 20 aplicada como presupuestos del mes', 'success');
      handleSelectTab('presupuestos');
      return;
    }

    void batchCreateRecordsInDb(uid, profileId, entries)
      .then(() => {
        notify('Regla 50 / 30 / 20 aplicada como presupuestos del mes', 'success');
        handleSelectTab('presupuestos');
      })
      .catch(() => notify('No se pudieron crear los presupuestos 50/30/20.', 'error'));
  };

  const handleApplyReceiptPlan = async (plan: ReceiptApplyPlan, comercio: string) => {
    if (!isCloud) {
      let nextData = data;
      for (const upd of plan.budgetUpdates) {
        nextData = updateLocalBudgetSpent(profileId, upd.budgetId, upd.nextSpent, upd.nextStatus);
      }
      if (plan.newBudgets.length > 0) {
        nextData = batchAddLocalRecords(profileId, plan.newBudgets);
      }
      setData(nextData);
      trackEvent('elemento_creado', {
        modulo: 'presupuestos',
        accion: 'factura_ia',
        cantidad: plan.budgetUpdates.length + plan.newBudgets.length,
        modo: 'local',
      });
      notify(`Factura de "${comercio}" aplicada a tus presupuestos`, 'success');
      return;
    }

    for (const upd of plan.budgetUpdates) {
      await updateBudgetSpentInDb(uid, profileId, upd.budgetId, upd.nextSpent, upd.nextStatus);
    }
    if (plan.newBudgets.length > 0) {
      await batchCreateRecordsInDb(uid, profileId, plan.newBudgets);
    }
    trackEvent('elemento_creado', {
      modulo: 'presupuestos',
      accion: 'factura_ia',
      cantidad: plan.budgetUpdates.length + plan.newBudgets.length,
      modo: 'cloud',
    });
    notify(`Factura de "${comercio}" sincronizada en tus presupuestos`, 'success');
  };

  const handleApplyInvestmentRecords = async (
    entries: Array<{ module: DataModuleKey; item: AnyFinanceRecord }>,
    projectName: string
  ) => {
    if (entries.length === 0) return;
    if (!isCloud) {
      setData(batchAddLocalRecords(profileId, entries));
      trackEvent('elemento_creado', {
        modulo: 'inversion',
        accion: 'proyecto_ia',
        cantidad: entries.length,
        modo: 'local',
      });
      notify(`Proyecto "${projectName}" cargado (${entries.length} registros)`, 'success');
      return;
    }
    await batchCreateRecordsInDb(uid, profileId, entries);
    trackEvent('elemento_creado', {
      modulo: 'inversion',
      accion: 'proyecto_ia',
      cantidad: entries.length,
      modo: 'cloud',
    });
    notify(`Proyecto "${projectName}" sincronizado (${entries.length} registros)`, 'success');
  };

  const handleImportExcelFile = async (file: File) => {
    try {
      const rows = await parseExcelFileToRows(file);
      const merged = mergeExcelRowsIntoAppData(createEmptyData(), rows);

      if (!isCloud) {
        const entries: Array<{ module: DataModuleKey; item: AnyFinanceRecord }> = [];
        (
          ['presupuestos', 'activos', 'pasivos', 'patrimonios', 'trading', 'objetivos'] as DataModuleKey[]
        ).forEach((mod) => {
          merged.nextData[mod].forEach((item) => entries.push({ module: mod, item }));
        });
        setData(batchAddLocalRecords(profileId, entries));
        setExcelModalOpen(false);
        notify(`${merged.importedCount} filas importadas al perfil local`, 'success');
        return;
      }

      const existingIds = new Set<string>([
        ...data.presupuestos.map((i) => i.id),
        ...data.activos.map((i) => i.id),
        ...data.pasivos.map((i) => i.id),
        ...data.patrimonios.map((i) => i.id),
        ...data.trading.map((i) => i.id),
        ...data.objetivos.map((i) => i.id),
      ]);

      const toCreate: Array<{ module: DataModuleKey; item: AnyFinanceRecord }> = [];
      const toUpdate: Array<{ module: DataModuleKey; item: AnyFinanceRecord }> = [];

      (
        ['presupuestos', 'activos', 'pasivos', 'patrimonios', 'trading', 'objetivos'] as DataModuleKey[]
      ).forEach((mod) => {
        merged.nextData[mod].forEach((item) => {
          if (existingIds.has(item.id)) {
            toUpdate.push({ module: mod, item });
          } else {
            toCreate.push({ module: mod, item: { ...item, id: createUid(mod.slice(0, 3)) } });
          }
        });
      });

      if (toCreate.length > 0) {
        await batchCreateRecordsInDb(uid, profileId, toCreate);
      }
      for (const entry of toUpdate) {
        await saveRecordInDb(uid, profileId, entry.module, entry.item, true);
      }
      setExcelModalOpen(false);
      notify(`${merged.importedCount} filas importadas al perfil activo`, 'success');
    } catch {
      notify('No se pudo leer o importar el archivo Excel.', 'error');
    }
  };

  const handleImportLocalLegacyData = async () => {
    if (!isCloud) return;
    const localData = collectLocalDataForCloudImport();
    const count = await importAppDataIntoProfile(uid, profileId, localData);
    clearLocalMigrationData();
    setHasLocalLegacyData(false);
    setProfileManagerOpen(false);
    notify(`${count} registros del navegador migrados a "${activeProfile.name}"`, 'success');
  };

  const meta = TAB_META[activeTab];

  return (
    <div className="min-h-[100dvh] flex flex-col md:flex-row bg-[#0f1412] text-[#e3ece8]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        storageMode={storageMode}
        signingIn={signingIn}
        userAccount={userAccount}
        profiles={profiles}
        activeProfile={activeProfile}
        onSwitchProfile={(id) => {
          void switchProfile(id)
            .then(() => {
              const target = profiles.find((p) => p.id === id);
              notify(`Perfil cambiado a "${target?.name || 'Perfil'}"`, 'info');
            })
            .catch(() => notify('No se pudo cambiar el perfil.', 'error'));
        }}
        onOpenProfileManager={() => setProfileManagerOpen(true)}
        onLinkGoogle={() => {
          void signInWithGoogle();
        }}
        onSignOut={() => {
          void signOutUser();
        }}
        onOpenExcel={() => setExcelModalOpen(true)}
        onRequestReset={requestResetAll}
        notificationAlertCount={activeAlertCount}
        drawerOpen={drawerOpen}
        onCloseDrawer={() => setDrawerOpen(false)}
      />

      <main className="flex-1 min-w-0 flex flex-col px-4 py-4 md:px-8 md:py-7 pb-28 md:pb-24 max-w-7xl mx-auto w-full">
        {!isOnline && (
          <div
            role="status"
            className="mb-4 px-4 py-2.5 rounded-lg bg-[#d9a324]/15 border border-[#d9a324]/40 text-[#d9a324] text-xs font-semibold flex items-center gap-2"
          >
            <WifiOff className="w-4 h-4 shrink-0" />
            {isCloud
              ? 'Sin conexión a internet — los cambios se sincronizarán al recuperar conexión.'
              : 'Sin conexión a internet — tus cambios se siguen guardando en este navegador.'}
          </div>
        )}

        {syncWarning && isCloud && (
          <div
            role="alert"
            className="mb-4 px-4 py-3 rounded-lg bg-red-950/50 border border-red-800/60 text-red-200 text-xs flex flex-wrap items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              {syncWarning}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={retryAccountSetup}
                className="px-2.5 py-1 rounded bg-[#2e453a] hover:bg-[#3b574a] text-white font-semibold"
              >
                Reintentar
              </button>
              <button
                type="button"
                onClick={enterLocalMode}
                className="px-2.5 py-1 rounded border border-[#2e453a] text-[#e3ece8] hover:text-white"
              >
                Usar modo navegador
              </button>
            </div>
          </div>
        )}

        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-6 border-b border-[#2e453a]/50">
          <div className="flex items-start gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir menú de navegación"
              className="md:hidden min-w-[44px] min-h-[44px] -ml-2 inline-flex items-center justify-center text-[#e3ece8] rounded-lg shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white truncate">
                {meta.title}
              </h1>
              <p className="text-xs sm:text-sm text-[#98aba2] mt-0.5 truncate">{meta.desc}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
            <button
              type="button"
              data-testid="header-notifications-btn"
              onClick={() => handleSelectTab('notificaciones')}
              aria-label={
                activeAlertCount > 0
                  ? `Abrir centro de notificaciones (${activeAlertCount} alertas activas)`
                  : 'Abrir centro de notificaciones'
              }
              className={`min-h-[38px] px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer border ${
                activeTab === 'notificaciones'
                  ? 'bg-[#2e453a] border-[#bfdd31]/50 text-[#bfdd31]'
                  : 'bg-[#17201c] hover:bg-[#2e453a]/60 border-[#2e453a] text-[#e3ece8]'
              }`}
            >
              <Bell className="w-4 h-4 text-[#bfdd31] shrink-0" />
              {activeAlertCount > 0 && (
                <span className="font-mono tabular-nums font-bold text-[#bfdd31]">
                  {activeAlertCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setProfileManagerOpen(true)}
              className="px-3 py-2 bg-[#17201c] hover:bg-[#2e453a]/60 border border-[#2e453a] text-[#e3ece8] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {isCloud ? (
                <Cloud className="w-3.5 h-3.5 text-[#bfdd31]" />
              ) : (
                <Layers className="w-3.5 h-3.5 text-[#d9a324]" />
              )}
              <span className="max-w-[130px] truncate">{activeProfile.name}</span>
              <span className="font-mono text-[#98aba2]">{activeProfile.currencyCode}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleExecuteTemplateFill(
                  activeTemplate,
                  ['presupuestos', 'activos', 'pasivos', 'patrimonios', 'trading'],
                  todayISO(),
                  todayISO()
                )
              }
              className="flex-1 sm:flex-none px-3.5 py-2 bg-[#17201c] hover:bg-[#2e453a]/60 border border-[#2e453a] text-[#e3ece8] rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Zap className="w-4 h-4 text-[#bfdd31]" />
              Auto-Rellenar
            </button>
            <button
              type="button"
              onClick={() => setExcelModalOpen(true)}
              className="flex-1 sm:flex-none px-3.5 py-2 bg-[#d9a324] hover:bg-[#e5b135] text-[#0f1412] rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel
            </button>
          </div>
        </header>

        <section className="flex-1">
          {loadingProfileData ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-[#98aba2] text-sm">
              <Loader2 className="w-6 h-6 animate-spin text-[#bfdd31]" />
              <span>Sincronizando perfil &ldquo;{activeProfile.name}&rdquo;...</span>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView data={data} onNavigate={handleSelectTab} />
              )}

              {activeTab === 'asistente' && (
                <AiAssistantView
                  data={data}
                  activeProfile={activeProfile}
                  onApplyReceiptPlan={handleApplyReceiptPlan}
                  onApplyInvestmentRecords={handleApplyInvestmentRecords}
                  onNavigate={handleSelectTab}
                />
              )}

              {activeTab === 'notificaciones' && (
                <NotificationsView
                  activeProfile={activeProfile}
                  data={data}
                  settings={notificationSettings}
                  capabilities={deviceNotifCaps}
                  history={notificationHistory}
                  onUpdateSettings={handleUpdateNotificationSettings}
                  onRequestPermission={async () => {
                    const perm = await requestOsNotificationPermission();
                    setDeviceNotifCaps(detectDeviceCapabilities());
                    if (perm === 'granted') {
                      notify('Notificaciones activadas en este dispositivo', 'success');
                      const welcome: EvaluatedAlert = {
                        id: 'os-activated',
                        dedupeKey: `os-activated:${Date.now()}`,
                        category: 'sistema',
                        severity: 'success',
                        title: 'Zai Analytics · Alertas activadas',
                        body: `Recibirás notificaciones configuradas para "${activeProfile.name}" en este dispositivo.`,
                        targetTab: 'notificaciones',
                        tag: 'zai-welcome',
                      };
                      const res = await dispatchSystemNotification(
                        welcome,
                        notificationSettings,
                        handleSelectTab
                      );
                      appendHistoryItems([res.historyItem]);
                    } else if (perm === 'denied') {
                      notify(
                        'Permiso denegado en el navegador. Actívalo desde el candado de la barra de direcciones.',
                        'error'
                      );
                    } else {
                      notify('Permiso de notificaciones pendiente.', 'info');
                    }
                  }}
                  onSendTestNotification={async () => {
                    const testAlert: EvaluatedAlert = {
                      id: 'test-notif',
                      dedupeKey: `test:${Date.now()}`,
                      category: 'sistema',
                      severity: 'info',
                      title: 'Zai Analytics · Notificación de prueba',
                      body: `Tus alertas de "${activeProfile.name}" están listas para avisarte en PC y celular.`,
                      targetTab: 'notificaciones',
                      tag: 'zai-test-notification',
                    };
                    const res = await dispatchSystemNotification(
                      testAlert,
                      notificationSettings,
                      handleSelectTab
                    );
                    appendHistoryItems([res.historyItem]);
                    notify(
                      res.deliveredVia === 'os'
                        ? 'Notificación enviada al sistema del dispositivo'
                        : 'Notificación de prueba registrada (activa el permiso para verla fuera de la app)',
                      'success'
                    );
                  }}
                  onSendSingleAlert={async (alert) => {
                    const res = await dispatchSystemNotification(
                      alert,
                      notificationSettings,
                      handleSelectTab
                    );
                    appendHistoryItems([res.historyItem]);
                    notify(
                      res.deliveredVia === 'os'
                        ? `Notificación "${alert.title}" enviada al dispositivo`
                        : `Alerta "${alert.title}" registrada en el historial`,
                      'info'
                    );
                  }}
                  onEvaluateAndSendAll={async () => {
                    clearSentDedupeKeys(activeProfileId);
                    const alerts = evaluateFinancialAlerts(
                      data,
                      notificationSettings,
                      activeProfile.currencySymbol || '$'
                    );
                    if (alerts.length === 0) {
                      notify('No hay alertas activas según tu configuración actual.', 'info');
                      return;
                    }
                    const items: NotificationHistoryItem[] = [];
                    for (const alert of alerts.slice(0, 5)) {
                      markDedupeKeySent(activeProfileId, alert.dedupeKey);
                      const res = await dispatchSystemNotification(
                        alert,
                        notificationSettings,
                        handleSelectTab
                      );
                      items.push(res.historyItem);
                    }
                    appendHistoryItems(items);
                    notify(
                      `${items.length} notificación(es) enviada(s) correctamente`,
                      'success'
                    );
                  }}
                  onMarkAllRead={() => {
                    const updated = notificationHistory.map((h) => ({ ...h, read: true }));
                    setNotificationHistory(saveNotificationHistory(activeProfileId, updated));
                  }}
                  onClearHistory={() => {
                    setNotificationHistory(saveNotificationHistory(activeProfileId, []));
                    clearSentDedupeKeys(activeProfileId);
                    notify('Historial de notificaciones limpiado', 'info');
                  }}
                  onNavigate={handleSelectTab}
                />
              )}

              {activeTab === 'presupuestos' && (
                <PresupuestosView
                  items={data.presupuestos}
                  onAdd={() => openNewRecord('presupuestos')}
                  onEdit={(id) => openEditRecord('presupuestos', id)}
                  onDelete={(id) => requestDeleteRecord('presupuestos', id)}
                  onAutofill={() => handleAutofillModule('presupuestos')}
                  onLogExpense={handleLogBudgetExpense}
                />
              )}

              {activeTab === 'activos' && (
                <ActivosView
                  items={data.activos}
                  onAdd={() => openNewRecord('activos')}
                  onEdit={(id) => openEditRecord('activos', id)}
                  onDelete={(id) => requestDeleteRecord('activos', id)}
                  onAutofill={() => handleAutofillModule('activos')}
                />
              )}

              {activeTab === 'pasivos' && (
                <PasivosView
                  items={data.pasivos}
                  onAdd={() => openNewRecord('pasivos')}
                  onEdit={(id) => openEditRecord('pasivos', id)}
                  onDelete={(id) => requestDeleteRecord('pasivos', id)}
                  onAutofill={() => handleAutofillModule('pasivos')}
                  onTogglePaid={handleTogglePasivoPaid}
                  onExportSingle={(item) => {
                    exportSinglePasivoToExcel(item);
                    notify(`Pasivo "${item.acreedor}" exportado`, 'success');
                  }}
                />
              )}

              {activeTab === 'patrimonios' && (
                <PatrimoniosView
                  items={data.patrimonios}
                  onAdd={() => openNewRecord('patrimonios')}
                  onEdit={(id) => openEditRecord('patrimonios', id)}
                  onDelete={(id) => requestDeleteRecord('patrimonios', id)}
                  onAutofill={() => handleAutofillModule('patrimonios')}
                />
              )}

              {activeTab === 'trading' && (
                <TradingView
                  items={data.trading}
                  onAdd={() => openNewRecord('trading')}
                  onEdit={(id) => openEditRecord('trading', id)}
                  onDelete={(id) => requestDeleteRecord('trading', id)}
                  onAutofill={() => handleAutofillModule('trading')}
                />
              )}

              {activeTab === 'objetivos' && (
                <ObjetivosView
                  items={data.objetivos}
                  onAdd={() => openNewRecord('objetivos')}
                  onEdit={(id) => openEditRecord('objetivos', id)}
                  onDelete={(id) => requestDeleteRecord('objetivos', id)}
                  onAutofill={() => handleAutofillModule('objetivos')}
                />
              )}

              {activeTab === 'economia' && (
                <EconomiaView onApplyRule503020ToBudgets={handleApplyRule503020ToBudgets} />
              )}

              {activeTab === 'autorellenado' && (
                <AutorellenadoView
                  templates={templates}
                  activeTemplateId={activeTemplateId}
                  onSelectTemplate={(id) => setActiveTemplateId(id)}
                  onSaveTemplate={(updated) => {
                    if (!isCloud) {
                      setTemplates(saveLocalTemplate(profileId, updated));
                      trackEvent('elemento_modificado', { modulo: 'plantillas', modo: 'local' });
                      notify('Plantilla guardada en el navegador', 'success');
                      return;
                    }
                    void saveTemplateInDb(uid, profileId, updated, true)
                      .then(() => {
                        trackEvent('elemento_modificado', { modulo: 'plantillas', modo: 'cloud' });
                        notify('Plantilla guardada en el perfil', 'success');
                      })
                      .catch(() => notify('No se pudo guardar la plantilla.', 'error'));
                  }}
                  onCreateTemplate={() => {
                    const fresh: AutofillTemplate = {
                      id: createUid('tpl'),
                      name: 'Nueva plantilla',
                      ruleAssetMin: 1000,
                      ruleAssetMax: 3000,
                      ruleLiabilityMin: 200,
                      ruleLiabilityMax: 1000,
                      ruleTradingAssets: 'BTC, ETH, SPY',
                      ruleIncomeConcepts: 'Nómina, Freelance',
                      ruleBudgetCategories: 'Vivienda, Alimentación, Ahorro',
                    };
                    setActiveTemplateId(fresh.id);
                    if (!isCloud) {
                      setTemplates(saveLocalTemplate(profileId, fresh));
                      trackEvent('elemento_creado', { modulo: 'plantillas', modo: 'local' });
                      notify('Nueva plantilla creada', 'info');
                      return;
                    }
                    void saveTemplateInDb(uid, profileId, fresh, false)
                      .then(() => {
                        trackEvent('elemento_creado', { modulo: 'plantillas', modo: 'cloud' });
                        notify('Nueva plantilla creada', 'info');
                      })
                      .catch(() => notify('No se pudo crear la plantilla.', 'error'));
                  }}
                  onDeleteTemplate={(id) => {
                    if (templates.length <= 1) {
                      notify('Debe quedar al menos una plantilla.', 'error');
                      return;
                    }
                    setDeleteDialog({
                      open: true,
                      mode: 'template',
                      id,
                      quote: '¿Descartando otra estrategia brillante?',
                    });
                  }}
                  onExecuteFill={handleExecuteTemplateFill}
                />
              )}
            </>
          )}
        </section>
      </main>

      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenDrawer={() => setDrawerOpen(true)}
      />

      <ProfileManagerModal
        isOpen={profileManagerOpen}
        profiles={profiles}
        activeProfile={activeProfile}
        hasLocalLegacyData={isCloud && hasLocalLegacyData}
        onClose={() => setProfileManagerOpen(false)}
        onSelectProfile={async (id) => {
          await switchProfile(id);
          const target = profiles.find((p) => p.id === id);
          notify(`Perfil cambiado a "${target?.name || 'Perfil'}"`, 'info');
        }}
        onCreateProfile={async (input) => {
          const created = await createProfile(input);
          notify(`Perfil "${created.name}" creado y activado`, 'success');
        }}
        onUpdateProfile={async (id, input) => {
          await updateProfile(id, input);
          notify('Perfil actualizado', 'success');
        }}
        onDeleteProfile={async (id) => {
          await deleteProfile(id);
          notify('Perfil eliminado', 'info');
        }}
        onImportLocalData={handleImportLocalLegacyData}
      />

      <RecordModal
        isOpen={recordModal.open}
        moduleKey={recordModal.moduleKey}
        editingId={recordModal.editingId}
        data={data}
        onClose={() => setRecordModal((prev) => ({ ...prev, open: false }))}
        onSave={handleSaveRecord}
        onNotify={notify}
      />

      <DeleteConfirmModal
        isOpen={deleteDialog.open}
        title={
          deleteDialog.mode === 'reset'
            ? `¿Limpiar registros de "${activeProfile.name}"?`
            : deleteDialog.mode === 'template'
              ? '¿Eliminar esta plantilla?'
              : '¿Seguro que deseas eliminar este registro?'
        }
        quote={deleteDialog.quote}
        description="Esta acción no se puede deshacer."
        confirmLabel={deleteDialog.mode === 'reset' ? 'Sí, limpiar perfil' : 'Sí, eliminar'}
        onCancel={() => setDeleteDialog((prev) => ({ ...prev, open: false }))}
        onConfirm={handleConfirmDelete}
      />

      <ExcelModal
        isOpen={excelModalOpen}
        onClose={() => setExcelModalOpen(false)}
        onExport={() => {
          exportAllToExcel(data);
          notify('Archivo Excel exportado correctamente', 'success');
        }}
        onImportFile={(file) => void handleImportExcelFile(file)}
      />

      <BananaMascot
        profileId={activeProfile.id}
        initialNotes={activeProfile.bananaNotes ?? ''}
        onSaveNotes={(val) => {
          void updateProfileBananaNotes(profileId, val).catch(() => {
            notify('No se pudieron sincronizar las notas.', 'error');
          });
        }}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
