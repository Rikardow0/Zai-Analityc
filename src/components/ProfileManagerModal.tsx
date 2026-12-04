import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Check,
  Edit3,
  Home,
  Plus,
  Trash2,
  TrendingUp,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { CurrencyCode, FinancialProfile, ProfileType } from '../types/finance';
import { CURRENCY_OPTIONS, PROFILE_TYPES } from '../utils/firestoreMapper';

interface ProfileManagerModalProps {
  isOpen: boolean;
  profiles: FinancialProfile[];
  activeProfile: FinancialProfile | null;
  hasLocalLegacyData: boolean;
  onClose: () => void;
  onSelectProfile: (profileId: string) => Promise<void>;
  onCreateProfile: (input: {
    name: string;
    profileType: ProfileType;
    currencyCode: CurrencyCode;
    monthlyIncomeGoal: number;
  }) => Promise<void>;
  onUpdateProfile: (
    profileId: string,
    input: {
      name: string;
      profileType: ProfileType;
      currencyCode: CurrencyCode;
      monthlyIncomeGoal: number;
    }
  ) => Promise<void>;
  onDeleteProfile: (profileId: string) => Promise<void>;
  onImportLocalData: () => Promise<void>;
}

const PROFILE_TYPE_ICON: Record<ProfileType, React.ComponentType<{ className?: string }>> = {
  Personal: UserIcon,
  Negocio: Briefcase,
  Familia: Home,
  Inversiones: TrendingUp,
};

export const ProfileManagerModal: React.FC<ProfileManagerModalProps> = ({
  isOpen,
  profiles,
  activeProfile,
  hasLocalLegacyData,
  onClose,
  onSelectProfile,
  onCreateProfile,
  onUpdateProfile,
  onDeleteProfile,
  onImportLocalData,
}) => {
  const [mode, setMode] = useState<'list' | 'create' | 'edit'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [profileType, setProfileType] = useState<ProfileType>('Personal');
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>('USD');
  const [monthlyIncomeGoal, setMonthlyIncomeGoal] = useState('3500');
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setMode('list');
      setEditingId(null);
      setConfirmDeleteId(null);
      setErrorMsg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const startCreate = () => {
    setEditingId(null);
    setName('');
    setProfileType('Negocio');
    setCurrencyCode(activeProfile?.currencyCode || 'USD');
    setMonthlyIncomeGoal('3000');
    setErrorMsg(null);
    setMode('create');
  };

  const startEdit = (profile: FinancialProfile) => {
    setEditingId(profile.id);
    setName(profile.name);
    setProfileType(profile.profileType);
    setCurrencyCode(profile.currencyCode);
    setMonthlyIncomeGoal(String(profile.monthlyIncomeGoal || 0));
    setErrorMsg(null);
    setMode('edit');
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg('Ingresa un nombre para el perfil.');
      return;
    }
    const goal = Math.max(0, Number(monthlyIncomeGoal) || 0);
    setBusy(true);
    setErrorMsg(null);
    try {
      if (mode === 'create') {
        await onCreateProfile({
          name: trimmed,
          profileType,
          currencyCode,
          monthlyIncomeGoal: goal,
        });
      } else if (mode === 'edit' && editingId) {
        await onUpdateProfile(editingId, {
          name: trimmed,
          profileType,
          currencyCode,
          monthlyIncomeGoal: goal,
        });
      }
      setMode('list');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el perfil.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (profileId: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await onDeleteProfile(profileId);
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo eliminar el perfil.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportLocal = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await onImportLocalData();
    } catch {
      setErrorMsg('No se pudieron importar los registros locales.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-manager-title"
      className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#17201c] border border-[#2e453a] rounded-2xl shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#2e453a]/60 flex items-center justify-between">
          <div>
            <h2 id="profile-manager-title" className="text-lg font-extrabold text-white">
              {mode === 'create'
                ? 'Crear perfil financiero'
                : mode === 'edit'
                  ? 'Editar perfil'
                  : 'Perfiles de tu cuenta'}
            </h2>
            <p className="text-xs text-[#98aba2] mt-0.5">
              {mode === 'list'
                ? 'Cada perfil mantiene sus propios presupuestos, cuentas, deudas y metas.'
                : 'Define el nombre, enfoque y moneda base del espacio de trabajo.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar gestor de perfiles"
            className="p-1.5 text-[#98aba2] hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-950/50 border border-red-800/60 text-red-200 text-xs"
            >
              {errorMsg}
            </div>
          )}

          {mode === 'list' ? (
            <>
              <div className="space-y-2.5">
                {profiles.map((profile) => {
                  const Icon = PROFILE_TYPE_ICON[profile.profileType] || UserIcon;
                  const isActive = activeProfile?.id === profile.id;
                  const isConfirmingDelete = confirmDeleteId === profile.id;

                  return (
                    <div
                      key={profile.id}
                      className={`p-3.5 rounded-xl border transition-colors ${
                        isActive
                          ? 'bg-[#2e453a]/35 border-[#bfdd31]/45'
                          : 'bg-[#0f1412] border-[#2e453a]/70 hover:border-[#2e453a]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (!isActive) {
                              void onSelectProfile(profile.id).then(onClose);
                            } else {
                              onClose();
                            }
                          }}
                          className="flex-1 flex items-center gap-3 text-left min-w-0"
                        >
                          <div
                            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border ${
                              isActive
                                ? 'bg-[#bfdd31]/15 border-[#bfdd31]/40 text-[#bfdd31]'
                                : 'bg-[#17201c] border-[#2e453a] text-[#98aba2]'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-white truncate">
                                {profile.name}
                              </span>
                              {isActive && (
                                <Check className="w-4 h-4 text-[#bfdd31] shrink-0" aria-label="Perfil activo" />
                              )}
                            </div>
                            <p className="text-xs text-[#98aba2] font-mono tabular-nums mt-0.5">
                              {profile.profileType} · {profile.currencyCode} ({profile.currencySymbol})
                              {profile.monthlyIncomeGoal > 0
                                ? ` · Meta ${profile.currencySymbol}${profile.monthlyIncomeGoal.toLocaleString('es-ES')}/mes`
                                : ''}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => startEdit(profile)}
                            aria-label={`Editar perfil ${profile.name}`}
                            className="p-2 text-[#98aba2] hover:text-white hover:bg-[#2e453a]/50 rounded-lg transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {profiles.length > 1 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                setConfirmDeleteId(isConfirmingDelete ? null : profile.id)
                              }
                              aria-label={`Eliminar perfil ${profile.name}`}
                              className="p-2 text-[#98aba2] hover:text-red-300 hover:bg-red-950/50 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isConfirmingDelete && (
                        <div className="mt-3 pt-3 border-t border-red-900/40 flex items-center justify-between gap-2 text-xs">
                          <span className="text-red-200">
                            ¿Eliminar este perfil y todos sus registros?
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1 rounded-md bg-[#17201c] text-[#98aba2] hover:text-white"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDelete(profile.id)}
                              className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-500 text-white font-bold"
                            >
                              Eliminar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={startCreate}
                className="w-full py-3 px-4 bg-[#bfdd31] hover:bg-[#cde847] text-[#0f1412] rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Crear nuevo perfil
              </button>

              {hasLocalLegacyData && activeProfile && (
                <div className="pt-3 border-t border-[#2e453a]/50 flex items-center justify-between gap-3">
                  <p className="text-xs text-[#98aba2] leading-relaxed">
                    Detectamos registros locales previos en este navegador. Puedes copiarlos al
                    perfil activo ({activeProfile.name}).
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleImportLocal()}
                    className="px-3 py-2 bg-[#2e453a] hover:bg-[#3a5749] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#bfdd31]" />
                    Importar
                  </button>
                </div>
              )}
            </>
          ) : (
            <form onSubmit={(e) => void handleSubmitForm(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="profile-name-input"
                  className="block text-xs font-semibold text-[#98aba2] mb-1.5"
                >
                  Nombre del perfil
                </label>
                <input
                  id="profile-name-input"
                  type="text"
                  maxLength={80}
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Negocio Principal, Finanzas Hogar, Portafolio 2026"
                  className="w-full bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-[#98aba2]/40 focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#98aba2] mb-1.5">
                  Tipo de perfil
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {PROFILE_TYPES.map((type) => {
                    const Icon = PROFILE_TYPE_ICON[type];
                    const selected = profileType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setProfileType(type)}
                        className={`px-3 py-2.5 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors ${
                          selected
                            ? 'bg-[#2e453a]/60 border-[#bfdd31]/50 text-[#bfdd31]'
                            : 'bg-[#0f1412] border-[#2e453a] text-[#e3ece8]/80 hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {type}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="profile-currency-select"
                    className="block text-xs font-semibold text-[#98aba2] mb-1.5"
                  >
                    Moneda
                  </label>
                  <select
                    id="profile-currency-select"
                    value={currencyCode}
                    onChange={(e) => setCurrencyCode(e.target.value as CurrencyCode)}
                    className="w-full bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none"
                  >
                    {CURRENCY_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="profile-goal-input"
                    className="block text-xs font-semibold text-[#98aba2] mb-1.5"
                  >
                    Meta de ingreso mensual
                  </label>
                  <input
                    id="profile-goal-input"
                    type="number"
                    min={0}
                    step="any"
                    value={monthlyIncomeGoal}
                    onChange={(e) => setMonthlyIncomeGoal(e.target.value)}
                    className="w-full bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setMode('list')}
                  className="px-4 py-2.5 bg-[#0f1412] hover:bg-[#1d2823] text-[#e3ece8] border border-[#2e453a] rounded-lg text-xs font-semibold"
                >
                  Volver
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 bg-[#bfdd31] hover:bg-[#cde847] disabled:opacity-60 text-[#0f1412] rounded-lg text-xs font-extrabold"
                >
                  {busy
                    ? 'Guardando...'
                    : mode === 'create'
                      ? 'Crear y activar'
                      : 'Guardar cambios'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
