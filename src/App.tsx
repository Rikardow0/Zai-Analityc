import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, Zap, FileSpreadsheet, WifiOff, Layers, Loader2 } from 'lucide-react';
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
import {
  ACTIVE_TAB_KEY,
  DATA_STORAGE_KEY,
  createEmptyData,
  loadAppData,
} from './utils/storage';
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
  updateProfileBananaNotesInDb,
} from './services/firestoreService';
import type { AnyFinanceRecord } from './utils/firestoreMapper';
import { AuthScreen } from './components/AuthScreen';
import { ProfileManagerModal } from './components/ProfileManagerModal';
import { Sidebar } from './components/Sidebar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { DashboardView } from './components/DashboardView';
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
import { RecordModal } from './components/RecordModal';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { ExcelModal } from './components/ExcelModal';
import { BananaMascot } from './components/BananaMascot';
import { ToastContainer } from './components/ToastContainer';

const BANANA_DELETE_QUOTES = [
  'Vaya, eliminando pruebas de tus malas decisiones...',
  '¿Te dio miedo ver el tamaño real de esa deuda?',
  'Si lo borramos, mágicamente deja de existir, ¿verdad?',
  'Un número menos, un dolor de cabeza menos...',
  'Adelante, destruye la evidencia. Yo no diré nada.',
];

const VALID_TABS: TabId[] = [
  'dashboard',
  'presupuestos',
  'activos',
  'pasivos',
  'patrimonios',
  'trading',
  'objetivos',
  'economia',
  'autorellenado',
];

const TAB_META: Record<TabId, { title: string; desc: string }> = {
  dashboard: {
    title: 'Dashboard Analítico',
    desc: 'Resumen consolidado de patrimonio, presupuestos, flujo y vencimientos.',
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

function detectLegacyLocalData(): boolean {
  try {
    const raw = localStorage.getItem(DATA_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<AppData>;
    return (
      (Array.isArray(parsed.presupuestos) && parsed.presupuestos.length > 0) ||
      (Array.isArray(parsed.activos) && parsed.activos.length > 0) ||
      (Array.isArray(parsed.pasivos) && parsed.pasivos.length > 0) ||
      (Array.isArray(parsed.patrimonios) && parsed.patrimonios.length > 0) ||
      (Array.isArray(parsed.trading) && parsed.trading.length > 0) ||
      (Array.isArray(parsed.objetivos) && parsed.objetivos.length > 0)
    );
  } catch {
    return false;
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const {
    user,
    authReady,
    initializingAccount,
    userAccount,
    profiles,
    activeProfile,
    signOutUser,
    switchProfile,
    createProfile,
    updateProfile,
    deleteProfile,
  } = useFirebase();

  const [data, setData] = useState<AppData>(() => createEmptyData());
  const [loadingProfileData, setLoadingProfileData] = useState(false);
  const [templates, setTemplates] = useState<AutofillTemplate[]>(() =>
    DEFAULT_TEMPLATES.map((t) => ({ ...t }))
  );
  const [activeTemplateId, setActiveTemplateId] = useState<string>(DEFAULT_TEMPLATES[0].id);
  const [fatalSyncError, setFatalSyncError] = useState<Error | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>(() => resolveInitialTab());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileManagerOpen, setProfileManagerOpen] = useState(false);
  const [hasLocalLegacyData, setHasLocalLegacyData] = useState(() => detectLegacyLocalData());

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

  if (fatalSyncError) {
    throw fatalSyncError;
  }

  const notify = useCallback((message: string, type: ToastMessage['type'] = 'success') => {
    const id = createUid('toast');
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Subscribe to Firestore records & templates for the active profile
  useEffect(() => {
    if (!authReady || !user || !activeProfile) {
      setData(createEmptyData());
      return;
    }

    setLoadingProfileData(true);

    const unsubRecords = subscribeProfileRecords(
      user.uid,
      activeProfile.id,
      (nextData) => {
        setData(nextData);
        setLoadingProfileData(false);
      },
      (err) => {
        setLoadingProfileData(false);
        setFatalSyncError(err instanceof Error ? err : new Error(String(err)));
      }
    );

    const unsubTemplates = subscribeProfileTemplates(
      user.uid,
      activeProfile.id,
      (nextTemplates) => {
        const usable =
          nextTemplates.length > 0 ? nextTemplates : DEFAULT_TEMPLATES.map((t) => ({ ...t }));
        setTemplates(usable);
        setActiveTemplateId((prev) => (usable.some((t) => t.id === prev) ? prev : usable[0].id));
      },
      (err) => {
        setFatalSyncError(err instanceof Error ? err : new Error(String(err)));
      }
    );

    return () => {
      unsubRecords();
      unsubTemplates();
    };
  }, [authReady, user, activeProfile]);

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

  // Auth loading state
  if (!authReady || (user && initializingAccount && !activeProfile)) {
    return (
      <div className="min-h-[100dvh] bg-[#0f1412] text-[#e3ece8] flex flex-col items-center justify-center p-6 gap-4">
        <div className="w-14 h-14 flex items-center justify-center bg-[#17201c] rounded-2xl border border-[#2e453a] shadow-lg">
          <span
            className="text-3xl font-extrabold text-[#d9a324] select-none leading-none"
            style={{ fontFamily: 'var(--font-kanji)' }}
          >
            財
          </span>
        </div>
        <div className="flex items-center gap-2.5 text-sm text-[#98aba2]">
          <Loader2 className="w-4 h-4 animate-spin text-[#bfdd31]" />
          <span>{user ? 'Cargando tus perfiles financieros...' : 'Verificando sesión...'}</span>
        </div>
      </div>
    );
  }

  // Gate entire application behind Google Sign-In
  if (!user) {
    return (
      <>
        <AuthScreen />
        <BananaMascot isAuthenticated={false} />
      </>
    );
  }

  const uid = user.uid;
  const profileId = activeProfile?.id || '';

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
    if (!profileId) return;
    setRecordModal((prev) => ({ ...prev, open: false }));
    void saveRecordInDb(uid, profileId, moduleKey, record, isEdit)
      .then(() => {
        notify(isEdit ? 'Registro actualizado en la nube' : 'Registro guardado en el perfil', 'success');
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
    if (!profileId) return;
    const current = deleteDialog;
    setDeleteDialog((prev) => ({ ...prev, open: false }));

    if (current.mode === 'record' && current.id) {
      void deleteRecordInDb(uid, profileId, current.id)
        .then(() => notify('Registro eliminado', 'success'))
        .catch(() => notify('No se pudo eliminar el registro.', 'error'));
    } else if (current.mode === 'reset') {
      void clearProfileRecordsInDb(uid, profileId)
        .then(() =>
          notify(`Registros del perfil "${activeProfile?.name || ''}" eliminados.`, 'info')
        )
        .catch(() => notify('No se pudieron limpiar los registros del perfil.', 'error'));
    } else if (current.mode === 'template' && current.id) {
      void deleteTemplateInDb(uid, profileId, current.id)
        .then(() => notify('Plantilla eliminada', 'info'))
        .catch(() => notify('No se pudo eliminar la plantilla.', 'error'));
    }
  };

  const handleLogBudgetExpense = (id: string, addedAmount: number) => {
    if (!profileId) return;
    const target = data.presupuestos.find((item) => item.id === id);
    if (!target) return;
    const nextSpent = Math.round((target.montoGastado + addedAmount) * 100) / 100;
    const { estado } = evaluateBudgetStatus(target.montoAsignado, nextSpent);
    void updateBudgetSpentInDb(uid, profileId, id, nextSpent, estado)
      .then(() => notify('Gasto aplicado al presupuesto', 'success'))
      .catch(() => notify('No se pudo actualizar el presupuesto.', 'error'));
  };

  const handleTogglePasivoPaid = (id: string, checked: boolean) => {
    if (!profileId) return;
    const target = data.pasivos.find((item) => item.id === id);
    if (!target) return;
    void togglePasivoPaidInDb(uid, profileId, target, checked, todayISO())
      .then(() => notify(`Pasivo marcado como ${checked ? 'Pagado' : 'Activo'}`, 'success'))
      .catch(() => notify('No se pudo actualizar el pasivo.', 'error'));
  };

  const handleAutofillModule = (moduleKey: DataModuleKey) => {
    if (!profileId) return;
    const generated = generateModuleRecords(moduleKey, activeTemplate, todayISO(), todayISO());
    const entries = generated.map((item) => ({
      module: moduleKey,
      item: item as AnyFinanceRecord,
    }));
    void batchCreateRecordsInDb(uid, profileId, entries)
      .then(() => notify(`${generated.length} registros generados en ${moduleKey}`, 'success'))
      .catch(() => notify('No se pudieron generar los registros.', 'error'));
  };

  const handleExecuteTemplateFill = (
    template: AutofillTemplate,
    modules: DataModuleKey[],
    startDate: string,
    endDate: string
  ) => {
    if (!profileId) return;
    if (modules.length === 0) {
      notify('Selecciona al menos un módulo para generar datos.', 'error');
      return;
    }
    const entries: Array<{ module: DataModuleKey; item: AnyFinanceRecord }> = [];
    modules.forEach((mod) => {
      const recs = generateModuleRecords(mod, template, startDate, endDate);
      recs.forEach((item) => entries.push({ module: mod, item: item as AnyFinanceRecord }));
    });
    void batchCreateRecordsInDb(uid, profileId, entries)
      .then(() =>
        notify(`Plantilla "${template.name}" inyectada: ${entries.length} registros`, 'success')
      )
      .catch(() => notify('Error al inyectar registros de la plantilla.', 'error'));
  };

  const handleApplyRule503020ToBudgets = (monthlyIncome: number) => {
    if (!profileId) return;
    if (monthlyIncome <= 0) {
      notify('Ingresa un ingreso mensual mayor a 0.', 'error');
      return;
    }
    const split = calculateRule503020(monthlyIncome);
    const mes = currentMonthISO();
    const fecha = `${mes}-01`;
    const sym = activeProfile?.currencySymbol || '$';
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
    void batchCreateRecordsInDb(
      uid,
      profileId,
      newBudgets.map((item) => ({ module: 'presupuestos', item }))
    )
      .then(() => {
        notify('Regla 50 / 30 / 20 aplicada como presupuestos del mes', 'success');
        handleSelectTab('presupuestos');
      })
      .catch(() => notify('No se pudieron crear los presupuestos 50/30/20.', 'error'));
  };

  const handleImportExcelFile = async (file: File) => {
    if (!profileId) return;
    try {
      const rows = await parseExcelFileToRows(file);
      const merged = mergeExcelRowsIntoAppData(createEmptyData(), rows);
      const entries: Array<{ module: DataModuleKey; item: AnyFinanceRecord }> = [];
      (
        ['presupuestos', 'activos', 'pasivos', 'patrimonios', 'trading', 'objetivos'] as DataModuleKey[]
      ).forEach((mod) => {
        merged.nextData[mod].forEach((item) => entries.push({ module: mod, item }));
      });
      await batchCreateRecordsInDb(uid, profileId, entries);
      setExcelModalOpen(false);
      notify(`${merged.importedCount} filas importadas al perfil activo`, 'success');
    } catch {
      notify('No se pudo leer o importar el archivo Excel.', 'error');
    }
  };

  const handleImportLocalLegacyData = async () => {
    if (!profileId) return;
    const localData = loadAppData();
    const count = await importAppDataIntoProfile(uid, profileId, localData);
    try {
      localStorage.removeItem(DATA_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    setHasLocalLegacyData(false);
    setProfileManagerOpen(false);
    notify(`${count} registros locales importados a "${activeProfile?.name || 'tu perfil'}"`, 'success');
  };

  const meta = TAB_META[activeTab];

  return (
    <div className="min-h-[100dvh] flex flex-col md:flex-row bg-[#0f1412] text-[#e3ece8]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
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
        onSignOut={() => {
          void signOutUser();
        }}
        onOpenExcel={() => setExcelModalOpen(true)}
        onRequestReset={requestResetAll}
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
            Sin conexión a internet — los cambios se sincronizarán al recuperar conexión.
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
            {activeProfile && (
              <button
                type="button"
                onClick={() => setProfileManagerOpen(true)}
                className="px-3 py-2 bg-[#17201c] hover:bg-[#2e453a]/60 border border-[#2e453a] text-[#e3ece8] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5 text-[#bfdd31]" />
                <span className="max-w-[130px] truncate">{activeProfile.name}</span>
                <span className="font-mono text-[#98aba2]">{activeProfile.currencyCode}</span>
              </button>
            )}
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
              <span>Sincronizando perfil &ldquo;{activeProfile?.name}&rdquo;...</span>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView data={data} onNavigate={handleSelectTab} />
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
                    if (!profileId) return;
                    void saveTemplateInDb(uid, profileId, updated, true)
                      .then(() => notify('Plantilla guardada en el perfil', 'success'))
                      .catch(() => notify('No se pudo guardar la plantilla.', 'error'));
                  }}
                  onCreateTemplate={() => {
                    if (!profileId) return;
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
                    void saveTemplateInDb(uid, profileId, fresh, false)
                      .then(() => notify('Nueva plantilla creada', 'info'))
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
        hasLocalLegacyData={hasLocalLegacyData}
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
            ? `¿Limpiar registros de "${activeProfile?.name || 'este perfil'}"?`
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
        profileId={activeProfile?.id}
        initialNotes={activeProfile?.bananaNotes ?? ''}
        onSaveNotes={(val) => {
          if (!profileId) return;
          void updateProfileBananaNotesInDb(uid, profileId, val).catch(() => {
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
