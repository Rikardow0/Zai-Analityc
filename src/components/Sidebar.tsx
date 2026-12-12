import React, { useState } from 'react';
import {
  LayoutDashboard,
  PieChart,
  Wallet,
  CreditCard,
  Landmark,
  TrendingUp,
  Target,
  Calculator,
  Sparkles,
  FileSpreadsheet,
  Trash2,
  X,
  ChevronDown,
  Check,
  SlidersHorizontal,
  LogOut,
  Briefcase,
  Home,
  User as UserIcon,
  HardDrive,
  Cloud,
  Loader2,
  Bot,
  Bell,
} from 'lucide-react';
import type { FinancialProfile, ProfileType, TabId, UserAccount } from '../types/finance';
import type { StorageMode } from '../services/localWorkspaceService';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  storageMode: StorageMode;
  signingIn: boolean;
  userAccount: UserAccount | null;
  profiles: FinancialProfile[];
  activeProfile: FinancialProfile | null;
  onSwitchProfile: (profileId: string) => void;
  onOpenProfileManager: () => void;
  onLinkGoogle: () => void;
  onSignOut: () => void;
  onOpenExcel: () => void;
  onRequestReset: () => void;
  notificationAlertCount?: number;
  drawerOpen: boolean;
  onCloseDrawer: () => void;
}

export const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Inicio', icon: LayoutDashboard },
  { id: 'asistente', label: 'Asistente IA', shortLabel: 'Asistente', icon: Bot },
  { id: 'presupuestos', label: 'Presupuestos', shortLabel: 'Presup.', icon: PieChart },
  { id: 'activos', label: 'Activos (Ingresos)', shortLabel: 'Activos', icon: Wallet },
  { id: 'pasivos', label: 'Pasivos (Deudas)', shortLabel: 'Pasivos', icon: CreditCard },
  { id: 'patrimonios', label: 'Patrimonios', shortLabel: 'Bienes', icon: Landmark },
  { id: 'trading', label: 'Trading & Inversión', shortLabel: 'Trading', icon: TrendingUp },
  { id: 'objetivos', label: 'Objetivos', shortLabel: 'Metas', icon: Target },
  { id: 'economia', label: 'Economía y Simuladores', shortLabel: 'Economía', icon: Calculator },
  { id: 'autorellenado', label: 'Motor Autorellenado', shortLabel: 'Plantillas', icon: Sparkles },
  { id: 'notificaciones', label: 'Notificaciones', shortLabel: 'Alertas', icon: Bell },
];

const PROFILE_ICON: Record<ProfileType, React.ComponentType<{ className?: string }>> = {
  Personal: UserIcon,
  Negocio: Briefcase,
  Familia: Home,
  Inversiones: TrendingUp,
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Z';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  storageMode,
  signingIn,
  userAccount,
  profiles,
  activeProfile,
  onSwitchProfile,
  onOpenProfileManager,
  onLinkGoogle,
  onSignOut,
  onOpenExcel,
  onRequestReset,
  notificationAlertCount = 0,
  drawerOpen,
  onCloseDrawer,
}) => {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [imgError, setImgError] = useState(false);

  const ActiveProfileIcon = activeProfile
    ? PROFILE_ICON[activeProfile.profileType] || UserIcon
    : UserIcon;

  return (
    <>
      {drawerOpen && (
        <div
          className="fixed inset-0 bg-black/65 z-40 md:hidden backdrop-blur-xs"
          onClick={onCloseDrawer}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Navegación principal"
        className={`fixed md:sticky top-0 inset-y-0 left-0 z-50 md:z-20 w-68 max-w-[85vw] h-[100dvh] bg-[#17201c] border-r border-[#2e453a]/60 flex flex-col justify-between p-5 transition-transform duration-200 ease-out shrink-0 overflow-y-auto ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div>
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 shrink-0 flex items-center justify-center bg-[#0f1412] rounded-xl border border-[#2e453a]">
                <span
                  className="text-2xl font-extrabold text-[#d9a324] select-none leading-none"
                  style={{ fontFamily: 'var(--font-kanji)' }}
                >
                  財
                </span>
              </div>
              <div className="min-w-0">
                <span className="block font-extrabold text-lg tracking-tight text-[#e3ece8] whitespace-nowrap">
                  Zai Analytics
                </span>
                <span className="block text-[11px] text-[#98aba2] whitespace-nowrap">
                  Finanzas y Economía
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="Cerrar menú lateral"
              className="md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center text-[#98aba2] hover:text-white rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Profile Switcher */}
          {activeProfile && (
            <div className="mb-5 relative">
              <button
                type="button"
                aria-expanded={switcherOpen}
                aria-label="Cambiar perfil financiero"
                onClick={() => setSwitcherOpen((prev) => !prev)}
                className="w-full p-2.5 rounded-xl bg-[#0f1412] hover:bg-[#131b18] border border-[#2e453a] flex items-center justify-between gap-2.5 text-left transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#2e453a]/50 border border-[#bfdd31]/30 flex items-center justify-center shrink-0 text-[#bfdd31]">
                    <ActiveProfileIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-xs font-bold text-white truncate">
                      {activeProfile.name}
                    </span>
                    <span className="block text-[11px] text-[#98aba2] font-mono truncate">
                      {activeProfile.profileType} · {activeProfile.currencyCode}
                    </span>
                  </div>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-[#98aba2] shrink-0 transition-transform ${
                    switcherOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {switcherOpen && (
                <div className="mt-1.5 bg-[#0f1412] border border-[#2e453a] rounded-xl p-1.5 shadow-xl space-y-1">
                  {profiles.map((prof) => {
                    const PIcon = PROFILE_ICON[prof.profileType] || UserIcon;
                    const isSelected = prof.id === activeProfile.id;
                    return (
                      <button
                        key={prof.id}
                        type="button"
                        onClick={() => {
                          setSwitcherOpen(false);
                          if (!isSelected) onSwitchProfile(prof.id);
                          onCloseDrawer();
                        }}
                        className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                          isSelected
                            ? 'bg-[#2e453a]/60 text-[#bfdd31] font-bold'
                            : 'text-[#e3ece8]/80 hover:bg-[#17201c] hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <PIcon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{prof.name}</span>
                        </span>
                        {isSelected ? (
                          <Check className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <span className="text-[10px] font-mono text-[#98aba2] shrink-0">
                            {prof.currencyCode}
                          </span>
                        )}
                      </button>
                    );
                  })}

                  <div className="pt-1 mt-1 border-t border-[#2e453a]/50">
                    <button
                      type="button"
                      onClick={() => {
                        setSwitcherOpen(false);
                        onOpenProfileManager();
                        onCloseDrawer();
                      }}
                      className="w-full px-2.5 py-2 rounded-lg text-xs font-semibold text-[#d9a324] hover:bg-[#17201c] flex items-center gap-2 transition-colors"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Gestionar perfiles
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <nav className="space-y-1" aria-label="Módulos financieros">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-left text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#2e453a]/60 text-[#bfdd31] border border-[#bfdd31]/25'
                      : 'text-[#e3ece8]/75 hover:bg-[#2e453a]/25 hover:text-white border border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#bfdd31]' : 'text-[#98aba2]'
                    }`}
                  />
                  <span className="truncate flex-1">{item.label}</span>
                  {item.id === 'notificaciones' && notificationAlertCount > 0 && (
                    <span className="text-[11px] font-mono tabular-nums font-bold text-[#bfdd31] shrink-0">
                      {notificationAlertCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-6 pt-4 border-t border-[#2e453a]/40 space-y-3 text-xs">
          <PWAInstallButton />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenExcel}
              className="py-2 px-3 bg-[#2e453a] hover:bg-[#3a5749] text-white rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#bfdd31]" />
              Excel
            </button>
            <button
              type="button"
              onClick={onRequestReset}
              className="py-2 px-3 bg-red-950/40 hover:bg-red-900/50 text-red-300 border border-red-800/40 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpiar
            </button>
          </div>

          {storageMode === 'cloud' && userAccount && (
            <div className="pt-3 border-t border-[#2e453a]/40 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {userAccount.photoURL && !imgError ? (
                  <img
                    src={userAccount.photoURL}
                    alt={userAccount.displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-8 h-8 rounded-full border border-[#2e453a] object-cover shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[#0f1412] border border-[#2e453a] text-[#bfdd31] font-bold text-xs flex items-center justify-center shrink-0">
                    {getInitials(userAccount.displayName)}
                  </div>
                )}
                <div className="min-w-0">
                  <span className="block text-xs font-bold text-[#e3ece8] truncate">
                    {userAccount.displayName}
                  </span>
                  <span className="block text-[10px] text-[#98aba2] truncate">
                    {userAccount.email}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Cerrar sesión de Google"
                title="Cerrar sesión"
                className="p-2 text-[#98aba2] hover:text-white hover:bg-[#2e453a]/40 rounded-lg transition-colors shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}

          {storageMode === 'local' && (
            <div className="pt-3 border-t border-[#2e453a]/40 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[#0f1412] border border-[#2e453a] text-[#bfdd31] flex items-center justify-center shrink-0">
                    <HardDrive className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-xs font-bold text-[#e3ece8] truncate">
                      Modo Navegador
                    </span>
                    <span className="block text-[10px] text-[#98aba2] truncate">
                      Guardado local en este equipo
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Volver a la pantalla de acceso"
                  title="Volver al inicio"
                  className="p-2 text-[#98aba2] hover:text-white hover:bg-[#2e453a]/40 rounded-lg transition-colors shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                data-testid="sidebar-link-google-btn"
                onClick={onLinkGoogle}
                disabled={signingIn}
                className="w-full py-2 px-3 bg-[#bfdd31]/15 hover:bg-[#bfdd31]/25 text-[#bfdd31] border border-[#bfdd31]/35 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
              >
                {signingIn ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Enlazando Google...
                  </>
                ) : (
                  <>
                    <Cloud className="w-3.5 h-3.5" />
                    Vincular cuenta Google
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
