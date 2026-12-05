import type {
  AppData,
  AutofillTemplate,
  CurrencyCode,
  DataModuleKey,
  FinancialProfile,
  PresupuestoItem,
  ProfileType,
} from '../types/finance';
import { DEFAULT_TEMPLATES, createUid } from '../utils/autofill';
import { sanitizeProfileInput } from '../utils/firestoreMapper';
import type { AnyFinanceRecord } from '../utils/firestoreMapper';
import { DATA_STORAGE_KEY, createEmptyData, createSeedData } from '../utils/storage';

export type StorageMode = 'none' | 'local' | 'cloud';

export const STORAGE_MODE_KEY = 'zai_storage_mode_v1';
export const LOCAL_PROFILES_KEY = 'zai_local_profiles_v1';
export const LOCAL_ACTIVE_PROFILE_KEY = 'zai_local_active_profile_v1';
const LOCAL_RECORDS_PREFIX = 'zai_local_records_v1_';
const LOCAL_TEMPLATES_PREFIX = 'zai_local_templates_v1_';
const LOCAL_OWNER_ID = 'local_browser';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): KeyValueStorage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage blocked
  }
  return null;
}

function safeReadJSON<T>(storage: KeyValueStorage | null, key: string): T | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteJSON(storage: KeyValueStorage | null, key: string, value: unknown): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function getSavedLocalModeFlag(storage: KeyValueStorage | null = getDefaultStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(STORAGE_MODE_KEY) === 'local';
  } catch {
    return false;
  }
}

export function setSavedLocalModeFlag(
  enabled: boolean,
  storage: KeyValueStorage | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    if (enabled) {
      storage.setItem(STORAGE_MODE_KEY, 'local');
    } else {
      storage.removeItem(STORAGE_MODE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function createDefaultLocalProfile(): FinancialProfile {
  return sanitizeProfileInput({
    id: 'local_personal',
    ownerId: LOCAL_OWNER_ID,
    name: 'Finanzas Personales',
    profileType: 'Personal',
    currencyCode: 'USD',
    monthlyIncomeGoal: 3500,
    bananaNotes: '',
  });
}

function readLegacyAppData(storage: KeyValueStorage | null): AppData | null {
  const parsed = safeReadJSON<Partial<AppData>>(storage, DATA_STORAGE_KEY);
  if (!parsed) return null;
  const hasAny =
    (Array.isArray(parsed.presupuestos) && parsed.presupuestos.length > 0) ||
    (Array.isArray(parsed.activos) && parsed.activos.length > 0) ||
    (Array.isArray(parsed.pasivos) && parsed.pasivos.length > 0) ||
    (Array.isArray(parsed.patrimonios) && parsed.patrimonios.length > 0) ||
    (Array.isArray(parsed.trading) && parsed.trading.length > 0) ||
    (Array.isArray(parsed.objetivos) && parsed.objetivos.length > 0);
  if (!hasAny) return null;
  return {
    presupuestos: Array.isArray(parsed.presupuestos) ? parsed.presupuestos : [],
    activos: Array.isArray(parsed.activos) ? parsed.activos : [],
    pasivos: Array.isArray(parsed.pasivos) ? parsed.pasivos : [],
    patrimonios: Array.isArray(parsed.patrimonios) ? parsed.patrimonios : [],
    trading: Array.isArray(parsed.trading) ? parsed.trading : [],
    objetivos: Array.isArray(parsed.objetivos) ? parsed.objetivos : [],
  };
}

export function ensureLocalWorkspace(storage: KeyValueStorage | null = getDefaultStorage()): {
  profiles: FinancialProfile[];
  activeProfileId: string;
} {
  let profiles = safeReadJSON<FinancialProfile[]>(storage, LOCAL_PROFILES_KEY);

  if (!Array.isArray(profiles) || profiles.length === 0) {
    const defaultProfile = createDefaultLocalProfile();
    profiles = [defaultProfile];
    safeWriteJSON(storage, LOCAL_PROFILES_KEY, profiles);
    safeWriteJSON(storage, LOCAL_ACTIVE_PROFILE_KEY, defaultProfile.id);

    const initialData = readLegacyAppData(storage) || createSeedData();
    safeWriteJSON(storage, `${LOCAL_RECORDS_PREFIX}${defaultProfile.id}`, initialData);
    safeWriteJSON(
      storage,
      `${LOCAL_TEMPLATES_PREFIX}${defaultProfile.id}`,
      DEFAULT_TEMPLATES.map((t) => ({ ...t }))
    );
    return { profiles, activeProfileId: defaultProfile.id };
  }

  const sanitizedProfiles = profiles
    .map((p) =>
      sanitizeProfileInput({
        id: p.id,
        ownerId: LOCAL_OWNER_ID,
        name: p.name,
        profileType: p.profileType,
        currencyCode: p.currencyCode,
        monthlyIncomeGoal: p.monthlyIncomeGoal,
        bananaNotes: p.bananaNotes,
      })
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));

  const savedActive = safeReadJSON<string>(storage, LOCAL_ACTIVE_PROFILE_KEY);
  const activeProfileId =
    savedActive && sanitizedProfiles.some((p) => p.id === savedActive)
      ? savedActive
      : sanitizedProfiles[0].id;

  safeWriteJSON(storage, LOCAL_ACTIVE_PROFILE_KEY, activeProfileId);
  return { profiles: sanitizedProfiles, activeProfileId };
}

export function setLocalActiveProfile(
  profileId: string,
  storage: KeyValueStorage | null = getDefaultStorage()
): void {
  safeWriteJSON(storage, LOCAL_ACTIVE_PROFILE_KEY, profileId);
}

export function createLocalProfile(
  input: {
    name: string;
    profileType: ProfileType;
    currencyCode: CurrencyCode;
    monthlyIncomeGoal: number;
  },
  storage: KeyValueStorage | null = getDefaultStorage()
): { created: FinancialProfile; profiles: FinancialProfile[] } {
  const { profiles } = ensureLocalWorkspace(storage);
  const created = sanitizeProfileInput({
    id: createUid('local_prof'),
    ownerId: LOCAL_OWNER_ID,
    name: input.name,
    profileType: input.profileType,
    currencyCode: input.currencyCode,
    monthlyIncomeGoal: input.monthlyIncomeGoal,
    bananaNotes: '',
  });
  const nextProfiles = [...profiles, created].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  safeWriteJSON(storage, LOCAL_PROFILES_KEY, nextProfiles);
  safeWriteJSON(storage, LOCAL_ACTIVE_PROFILE_KEY, created.id);
  safeWriteJSON(storage, `${LOCAL_RECORDS_PREFIX}${created.id}`, createEmptyData());
  safeWriteJSON(
    storage,
    `${LOCAL_TEMPLATES_PREFIX}${created.id}`,
    DEFAULT_TEMPLATES.map((t) => ({ ...t }))
  );
  return { created, profiles: nextProfiles };
}

export function updateLocalProfile(
  profileId: string,
  input: {
    name: string;
    profileType: ProfileType;
    currencyCode: CurrencyCode;
    monthlyIncomeGoal: number;
  },
  storage: KeyValueStorage | null = getDefaultStorage()
): FinancialProfile[] {
  const { profiles } = ensureLocalWorkspace(storage);
  const nextProfiles = profiles
    .map((p) =>
      p.id === profileId
        ? sanitizeProfileInput({
            ...p,
            name: input.name,
            profileType: input.profileType,
            currencyCode: input.currencyCode,
            monthlyIncomeGoal: input.monthlyIncomeGoal,
          })
        : p
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  safeWriteJSON(storage, LOCAL_PROFILES_KEY, nextProfiles);
  return nextProfiles;
}

export function updateLocalBananaNotes(
  profileId: string,
  notes: string,
  storage: KeyValueStorage | null = getDefaultStorage()
): FinancialProfile[] {
  const { profiles } = ensureLocalWorkspace(storage);
  const nextProfiles = profiles.map((p) =>
    p.id === profileId ? { ...p, bananaNotes: notes.slice(0, 2000) } : p
  );
  safeWriteJSON(storage, LOCAL_PROFILES_KEY, nextProfiles);
  return nextProfiles;
}

export function deleteLocalProfile(
  profileId: string,
  storage: KeyValueStorage | null = getDefaultStorage()
): { profiles: FinancialProfile[]; activeProfileId: string } {
  const { profiles, activeProfileId } = ensureLocalWorkspace(storage);
  const remaining = profiles.filter((p) => p.id !== profileId);
  if (remaining.length === 0) {
    throw new Error('Debes conservar al menos un perfil financiero.');
  }
  const nextActive = activeProfileId === profileId ? remaining[0].id : activeProfileId;
  safeWriteJSON(storage, LOCAL_PROFILES_KEY, remaining);
  safeWriteJSON(storage, LOCAL_ACTIVE_PROFILE_KEY, nextActive);
  try {
    storage?.removeItem(`${LOCAL_RECORDS_PREFIX}${profileId}`);
    storage?.removeItem(`${LOCAL_TEMPLATES_PREFIX}${profileId}`);
  } catch {
    // Ignore storage removal errors
  }
  return { profiles: remaining, activeProfileId: nextActive };
}

export function loadLocalProfileRecords(
  profileId: string,
  storage: KeyValueStorage | null = getDefaultStorage()
): AppData {
  const parsed = safeReadJSON<Partial<AppData>>(storage, `${LOCAL_RECORDS_PREFIX}${profileId}`);
  if (!parsed) return createEmptyData();
  return {
    presupuestos: Array.isArray(parsed.presupuestos) ? parsed.presupuestos : [],
    activos: Array.isArray(parsed.activos) ? parsed.activos : [],
    pasivos: Array.isArray(parsed.pasivos) ? parsed.pasivos : [],
    patrimonios: Array.isArray(parsed.patrimonios) ? parsed.patrimonios : [],
    trading: Array.isArray(parsed.trading) ? parsed.trading : [],
    objetivos: Array.isArray(parsed.objetivos) ? parsed.objetivos : [],
  };
}

export function saveLocalProfileRecords(
  profileId: string,
  data: AppData,
  storage: KeyValueStorage | null = getDefaultStorage()
): void {
  safeWriteJSON(storage, `${LOCAL_RECORDS_PREFIX}${profileId}`, data);
}

export function saveLocalRecord(
  profileId: string,
  moduleKey: DataModuleKey,
  record: AnyFinanceRecord,
  isEdit: boolean,
  storage: KeyValueStorage | null = getDefaultStorage()
): AppData {
  const current = loadLocalProfileRecords(profileId, storage);
  const list = [...(current[moduleKey] as AnyFinanceRecord[])];
  const idx = list.findIndex((item) => item.id === record.id);
  if (isEdit && idx >= 0) {
    list[idx] = record;
  } else if (idx >= 0) {
    list[idx] = record;
  } else {
    list.unshift(record);
  }
  const next: AppData = { ...current, [moduleKey]: list };
  saveLocalProfileRecords(profileId, next, storage);
  return next;
}

export function deleteLocalRecord(
  profileId: string,
  moduleKey: DataModuleKey,
  id: string,
  storage: KeyValueStorage | null = getDefaultStorage()
): AppData {
  const current = loadLocalProfileRecords(profileId, storage);
  const next: AppData = {
    ...current,
    [moduleKey]: (current[moduleKey] as AnyFinanceRecord[]).filter((item) => item.id !== id),
  };
  saveLocalProfileRecords(profileId, next, storage);
  return next;
}

export function clearLocalProfileRecords(
  profileId: string,
  storage: KeyValueStorage | null = getDefaultStorage()
): AppData {
  const empty = createEmptyData();
  saveLocalProfileRecords(profileId, empty, storage);
  return empty;
}

export function batchAddLocalRecords(
  profileId: string,
  entries: Array<{ module: DataModuleKey; item: AnyFinanceRecord }>,
  storage: KeyValueStorage | null = getDefaultStorage()
): AppData {
  const current = loadLocalProfileRecords(profileId, storage);
  const next: AppData = {
    presupuestos: [...current.presupuestos],
    activos: [...current.activos],
    pasivos: [...current.pasivos],
    patrimonios: [...current.patrimonios],
    trading: [...current.trading],
    objetivos: [...current.objetivos],
  };

  for (const { module, item } of entries) {
    const arr = next[module] as AnyFinanceRecord[];
    const idx = arr.findIndex((existing) => existing.id === item.id);
    if (idx >= 0) {
      arr[idx] = item;
    } else {
      arr.unshift(item);
    }
  }

  saveLocalProfileRecords(profileId, next, storage);
  return next;
}

export function updateLocalBudgetSpent(
  profileId: string,
  recordId: string,
  nextSpent: number,
  nextStatus: PresupuestoItem['estado'],
  storage: KeyValueStorage | null = getDefaultStorage()
): AppData {
  const current = loadLocalProfileRecords(profileId, storage);
  const next: AppData = {
    ...current,
    presupuestos: current.presupuestos.map((item) =>
      item.id === recordId
        ? {
            ...item,
            montoGastado: Math.round(nextSpent * 100) / 100,
            estado: nextStatus,
          }
        : item
    ),
  };
  saveLocalProfileRecords(profileId, next, storage);
  return next;
}

export function toggleLocalPasivoPaid(
  profileId: string,
  recordId: string,
  checked: boolean,
  today: string,
  storage: KeyValueStorage | null = getDefaultStorage()
): AppData {
  const current = loadLocalProfileRecords(profileId, storage);
  const next: AppData = {
    ...current,
    pasivos: current.pasivos.map((item) => {
      if (item.id !== recordId) return item;
      const prevRemaining = item.montoRestante > 0 ? item.montoRestante : item.montoTotal;
      return {
        ...item,
        montoRestante: checked ? 0 : item._prevMontoRestante ?? item.montoTotal,
        estado: checked ? 'Pagado' : 'Activo',
        fechaPagoReal: checked ? today : '',
        _prevMontoRestante: checked ? prevRemaining : undefined,
      };
    }),
  };
  saveLocalProfileRecords(profileId, next, storage);
  return next;
}

export function loadLocalProfileTemplates(
  profileId: string,
  storage: KeyValueStorage | null = getDefaultStorage()
): AutofillTemplate[] {
  const parsed = safeReadJSON<AutofillTemplate[]>(storage, `${LOCAL_TEMPLATES_PREFIX}${profileId}`);
  if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  return DEFAULT_TEMPLATES.map((t) => ({ ...t }));
}

export function saveLocalTemplate(
  profileId: string,
  template: AutofillTemplate,
  storage: KeyValueStorage | null = getDefaultStorage()
): AutofillTemplate[] {
  const current = loadLocalProfileTemplates(profileId, storage);
  const idx = current.findIndex((t) => t.id === template.id);
  const next =
    idx >= 0
      ? current.map((t, i) => (i === idx ? template : t))
      : [...current, template];
  safeWriteJSON(storage, `${LOCAL_TEMPLATES_PREFIX}${profileId}`, next);
  return next;
}

export function deleteLocalTemplate(
  profileId: string,
  templateId: string,
  storage: KeyValueStorage | null = getDefaultStorage()
): AutofillTemplate[] {
  const current = loadLocalProfileTemplates(profileId, storage);
  const next = current.filter((t) => t.id !== templateId);
  const finalList = next.length > 0 ? next : DEFAULT_TEMPLATES.map((t) => ({ ...t }));
  safeWriteJSON(storage, `${LOCAL_TEMPLATES_PREFIX}${profileId}`, finalList);
  return finalList;
}

export function countLocalBrowserRecords(
  storage: KeyValueStorage | null = getDefaultStorage()
): number {
  let total = 0;
  const legacy = readLegacyAppData(storage);
  if (legacy) {
    total +=
      legacy.presupuestos.length +
      legacy.activos.length +
      legacy.pasivos.length +
      legacy.patrimonios.length +
      legacy.trading.length +
      legacy.objetivos.length;
  }
  const profiles = safeReadJSON<FinancialProfile[]>(storage, LOCAL_PROFILES_KEY);
  if (Array.isArray(profiles)) {
    for (const p of profiles) {
      const rec = loadLocalProfileRecords(p.id, storage);
      total +=
        rec.presupuestos.length +
        rec.activos.length +
        rec.pasivos.length +
        rec.patrimonios.length +
        rec.trading.length +
        rec.objetivos.length;
    }
  }
  return total;
}

export function collectLocalDataForCloudImport(
  storage: KeyValueStorage | null = getDefaultStorage()
): AppData {
  const combined = createEmptyData();
  const seen = new Set<string>();
  const appendData = (src: AppData) => {
    (
      ['presupuestos', 'activos', 'pasivos', 'patrimonios', 'trading', 'objetivos'] as DataModuleKey[]
    ).forEach((mod) => {
      src[mod].forEach((item) => {
        const key = `${mod}:${item.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          (combined[mod] as AnyFinanceRecord[]).push(item);
        }
      });
    });
  };

  const profiles = safeReadJSON<FinancialProfile[]>(storage, LOCAL_PROFILES_KEY);
  if (Array.isArray(profiles) && profiles.length > 0) {
    for (const p of profiles) {
      appendData(loadLocalProfileRecords(p.id, storage));
    }
  } else {
    const legacy = readLegacyAppData(storage);
    if (legacy) appendData(legacy);
  }
  return combined;
}

export function clearLocalMigrationData(
  storage: KeyValueStorage | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(DATA_STORAGE_KEY);
    const profiles = safeReadJSON<FinancialProfile[]>(storage, LOCAL_PROFILES_KEY);
    if (Array.isArray(profiles)) {
      for (const p of profiles) {
        storage.removeItem(`${LOCAL_RECORDS_PREFIX}${p.id}`);
        storage.removeItem(`${LOCAL_TEMPLATES_PREFIX}${p.id}`);
      }
    }
    storage.removeItem(LOCAL_PROFILES_KEY);
    storage.removeItem(LOCAL_ACTIVE_PROFILE_KEY);
  } catch {
    // Ignore storage errors
  }
}
