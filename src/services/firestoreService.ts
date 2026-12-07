import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  createFirestoreError,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type {
  AppData,
  AutofillTemplate,
  AutofillTemplateDoc,
  CurrencyCode,
  DataModuleKey,
  FinancialProfile,
  FinancialRecordDoc,
  PasivoItem,
  PresupuestoItem,
  ProfileType,
  UserAccount,
} from '../types/finance';
import { DEFAULT_TEMPLATES, createUid } from '../utils/autofill';
import { createSeedData } from '../utils/storage';
import {
  clampString,
  firestoreDocsToAppData,
  moduleRecordToFirestoreDoc,
  sanitizeFirestoreId,
  sanitizeProfileInput,
  sanitizeTemplateDoc,
  templateDocToModel,
  type AnyFinanceRecord,
} from '../utils/firestoreMapper';

// Keep batch chunks <= 8 so every child write stays safely under Firestore's 10 get() rule lookup limit
const BATCH_LIMIT = 8;
const BOOTSTRAP_TIMEOUT_MS = 12000;

function isTransientFirestoreError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    code.includes('unavailable') ||
    code.includes('deadline-exceeded') ||
    msg.includes('unavailable') ||
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore')
  );
}

async function withTransientRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  let lastErr: unknown;
  while (attempt <= maxRetries) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransientFirestoreError(err) || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => globalThis.setTimeout(resolve, 600 * (attempt + 1)));
      attempt += 1;
    }
  }
  throw lastErr;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = globalThis.setTimeout(() => {
      const err = new Error(`Tiempo de espera agotado al conectar con Firestore (${label}).`) as Error & {
        code?: string;
      };
      err.code = 'auth/account-bootstrap-timeout';
      reject(err);
    }, ms);

    promise.then(
      (val) => {
        globalThis.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        globalThis.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function mapSnapshotProfile(id: string, uid: string, raw: Partial<FinancialProfile>): FinancialProfile {
  return sanitizeProfileInput({
    id,
    ownerId: raw.ownerId || uid,
    name: raw.name || 'Perfil',
    profileType: (raw.profileType as ProfileType) || 'Personal',
    currencyCode: (raw.currencyCode as CurrencyCode) || 'USD',
    monthlyIncomeGoal: typeof raw.monthlyIncomeGoal === 'number' ? raw.monthlyIncomeGoal : 0,
    bananaNotes: typeof raw.bananaNotes === 'string' ? raw.bananaNotes : '',
  });
}

export async function ensureUserAndDefaultProfile(user: User): Promise<{
  account: UserAccount;
  profiles: FinancialProfile[];
  activeProfileId: string;
}> {
  const uid = sanitizeFirestoreId(user.uid, 'usr');
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  const email = clampString(user.email || `${uid}@google.user`, 254, `${uid}@google.user`);
  const fallbackName = email.split('@')[0] || 'Usuario';
  const displayName = clampString(user.displayName || fallbackName, 120, 'Usuario');
  const photoURL = clampString(user.photoURL || '', 500);

  let activeProfileId = '';

  try {
    const userSnap = await withTransientRetry(() =>
      withTimeout(getDoc(userRef), BOOTSTRAP_TIMEOUT_MS, 'leer cuenta')
    );
    if (!userSnap.exists()) {
      await withTransientRetry(() =>
        withTimeout(
          setDoc(userRef, {
            uid,
            displayName,
            email,
            photoURL,
            activeProfileId: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          BOOTSTRAP_TIMEOUT_MS,
          'crear cuenta'
        )
      );
    } else {
      const existing = userSnap.data() as Partial<UserAccount>;
      activeProfileId = typeof existing.activeProfileId === 'string' ? existing.activeProfileId : '';
      if (
        existing.displayName !== displayName ||
        existing.email !== email ||
        (existing.photoURL || '') !== photoURL
      ) {
        await withTransientRetry(() =>
          withTimeout(
            updateDoc(userRef, {
              displayName,
              email,
              photoURL,
              updatedAt: serverTimestamp(),
            }),
            BOOTSTRAP_TIMEOUT_MS,
            'actualizar cuenta'
          )
        );
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  const profilesPath = `users/${uid}/profiles`;
  const profilesQuery = query(
    collection(db, 'users', uid, 'profiles'),
    where('ownerId', '==', uid),
    limit(50)
  );

  let profiles: FinancialProfile[] = [];
  try {
    const snap = await withTransientRetry(() =>
      withTimeout(getDocs(profilesQuery), BOOTSTRAP_TIMEOUT_MS, 'cargar perfiles')
    );
    profiles = snap.docs
      .map((d) => mapSnapshotProfile(d.id, uid, d.data() as Partial<FinancialProfile>))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, profilesPath);
  }

  if (profiles.length === 0) {
    const defaultProfile = sanitizeProfileInput({
      id: 'prof_personal',
      ownerId: uid,
      name: 'Finanzas Personales',
      profileType: 'Personal',
      currencyCode: 'USD',
      monthlyIncomeGoal: 3500,
      bananaNotes: '',
    });

    const profilePath = `users/${uid}/profiles/${defaultProfile.id}`;
    try {
      await setDoc(doc(db, 'users', uid, 'profiles', defaultProfile.id), {
        ...defaultProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, profilePath);
    }

    profiles = [defaultProfile];
    activeProfileId = defaultProfile.id;

    try {
      await updateDoc(userRef, {
        activeProfileId,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, userPath);
    }

    // Seed starter records & default autofill templates idempotently (non-blocking if partially seeded)
    try {
      await seedProfileStarterData(uid, defaultProfile.id);
    } catch (seedErr) {
      console.warn('Starter seed skipped or partially completed:', seedErr);
    }
  } else if (!activeProfileId || !profiles.some((p) => p.id === activeProfileId)) {
    activeProfileId = profiles[0].id;
    try {
      await updateDoc(userRef, {
        activeProfileId,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, userPath);
    }
  }

  return {
    account: {
      uid,
      displayName,
      email,
      photoURL,
      activeProfileId,
    },
    profiles,
    activeProfileId,
  };
}

async function seedProfileStarterData(uid: string, profileId: string): Promise<void> {
  // Guard: skip seeding if records already exist in this profile
  const existingRecSnap = await getDocs(
    query(
      collection(db, 'users', uid, 'profiles', profileId, 'records'),
      where('ownerId', '==', uid),
      limit(1)
    )
  );
  if (existingRecSnap.empty) {
    const seed = createSeedData();
    const entries: Array<{ module: DataModuleKey; item: AnyFinanceRecord }> = [];
    (
      ['presupuestos', 'activos', 'pasivos', 'patrimonios', 'trading', 'objetivos'] as DataModuleKey[]
    ).forEach((mod) => {
      seed[mod].forEach((item) => {
        entries.push({
          module: mod,
          item: { ...item, id: createUid(mod.slice(0, 3)) },
        });
      });
    });

    await batchCreateRecordsInDb(uid, profileId, entries);
  }

  const existingTplSnap = await getDocs(
    query(
      collection(db, 'users', uid, 'profiles', profileId, 'templates'),
      where('ownerId', '==', uid),
      limit(1)
    )
  );
  if (existingTplSnap.empty) {
    const templatesPath = `users/${uid}/profiles/${profileId}/templates`;
    try {
      const batch = writeBatch(db);
      DEFAULT_TEMPLATES.forEach((tpl) => {
        const sanitized = sanitizeTemplateDoc(tpl, uid, profileId);
        const ref = doc(db, 'users', uid, 'profiles', profileId, 'templates', sanitized.id);
        batch.set(ref, {
          ...sanitized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, templatesPath);
    }
  }
}

export function subscribeUserAccount(
  uid: string,
  onData: (account: UserAccount | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data() as Partial<UserAccount>;
      onData({
        uid: d.uid || uid,
        displayName: d.displayName || 'Usuario',
        email: d.email || '',
        photoURL: d.photoURL || '',
        activeProfileId: d.activeProfileId || '',
      });
    },
    (err) => {
      const structured = createFirestoreError(err, OperationType.GET, path);
      if (onError) onError(structured);
    }
  );
}

export function subscribeProfiles(
  uid: string,
  onData: (profiles: FinancialProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/profiles`;
  const q = query(
    collection(db, 'users', uid, 'profiles'),
    where('ownerId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapSnapshotProfile(d.id, uid, d.data() as Partial<FinancialProfile>))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
      onData(list);
    },
    (err) => {
      const structured = createFirestoreError(err, OperationType.LIST, path);
      if (onError) onError(structured);
    }
  );
}

export function subscribeProfileRecords(
  uid: string,
  profileId: string,
  onData: (data: AppData) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/profiles/${profileId}/records`;
  // Single where('ownerId', '==', uid) avoids composite index failures on Firestore Enterprise Edition
  const q = query(
    collection(db, 'users', uid, 'profiles', profileId, 'records'),
    where('ownerId', '==', uid),
    limit(500)
  );
  return onSnapshot(
    q,
    (snap) => {
      const docs: FinancialRecordDoc[] = snap.docs.map((d) => d.data() as FinancialRecordDoc);
      docs.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
      onData(firestoreDocsToAppData(docs));
    },
    (err) => {
      const structured = createFirestoreError(err, OperationType.LIST, path);
      if (onError) onError(structured);
    }
  );
}

export function subscribeProfileTemplates(
  uid: string,
  profileId: string,
  onData: (templates: AutofillTemplate[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/profiles/${profileId}/templates`;
  const q = query(
    collection(db, 'users', uid, 'profiles', profileId, 'templates'),
    where('ownerId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const templates = snap.docs
        .map((d) => templateDocToModel(d.data() as AutofillTemplateDoc))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
      onData(templates);
    },
    (err) => {
      const structured = createFirestoreError(err, OperationType.LIST, path);
      if (onError) onError(structured);
    }
  );
}

export async function setActiveProfileInDb(uid: string, profileId: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeProfileId: sanitizeFirestoreId(profileId, 'prof'),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createProfileInDb(
  uid: string,
  input: {
    name: string;
    profileType: ProfileType;
    currencyCode: CurrencyCode;
    monthlyIncomeGoal: number;
  }
): Promise<FinancialProfile> {
  const profile = sanitizeProfileInput({
    id: createUid('prof'),
    ownerId: uid,
    name: input.name,
    profileType: input.profileType,
    currencyCode: input.currencyCode,
    monthlyIncomeGoal: input.monthlyIncomeGoal,
    bananaNotes: '',
  });

  const profilePath = `users/${uid}/profiles/${profile.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'profiles', profile.id), {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, profilePath);
  }

  const templatesPath = `users/${uid}/profiles/${profile.id}/templates`;
  try {
    const batch = writeBatch(db);
    DEFAULT_TEMPLATES.forEach((tpl) => {
      const sanitized = sanitizeTemplateDoc(tpl, uid, profile.id);
      batch.set(doc(db, 'users', uid, 'profiles', profile.id, 'templates', sanitized.id), {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, templatesPath);
  }

  await setActiveProfileInDb(uid, profile.id);
  return profile;
}

export async function updateProfileInDb(
  uid: string,
  profileId: string,
  input: {
    name: string;
    profileType: ProfileType;
    currencyCode: CurrencyCode;
    monthlyIncomeGoal: number;
  }
): Promise<void> {
  const sanitized = sanitizeProfileInput({
    id: profileId,
    ownerId: uid,
    name: input.name,
    profileType: input.profileType,
    currencyCode: input.currencyCode,
    monthlyIncomeGoal: input.monthlyIncomeGoal,
  });

  const path = `users/${uid}/profiles/${profileId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'profiles', profileId), {
      name: sanitized.name,
      profileType: sanitized.profileType,
      currencyCode: sanitized.currencyCode,
      currencySymbol: sanitized.currencySymbol,
      monthlyIncomeGoal: sanitized.monthlyIncomeGoal,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateProfileBananaNotesInDb(
  uid: string,
  profileId: string,
  notes: string
): Promise<void> {
  const path = `users/${uid}/profiles/${profileId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'profiles', profileId), {
      bananaNotes: clampString(notes, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteProfileInDb(
  uid: string,
  profileId: string,
  fallbackActiveProfileId: string
): Promise<void> {
  // Delete child records & templates FIRST while parent profile exists
  await clearProfileRecordsInDb(uid, profileId);

  const templatesPath = `users/${uid}/profiles/${profileId}/templates`;
  try {
    const tplQuery = query(
      collection(db, 'users', uid, 'profiles', profileId, 'templates'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const tplSnap = await getDocs(tplQuery);
    for (let i = 0; i < tplSnap.docs.length; i += BATCH_LIMIT) {
      const batch = writeBatch(db);
      tplSnap.docs.slice(i, i + BATCH_LIMIT).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, templatesPath);
  }

  const profilePath = `users/${uid}/profiles/${profileId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'profiles', profileId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, profilePath);
  }

  await setActiveProfileInDb(uid, fallbackActiveProfileId);
}

export async function saveRecordInDb(
  uid: string,
  profileId: string,
  module: DataModuleKey,
  item: AnyFinanceRecord,
  isEdit: boolean
): Promise<void> {
  const payload = moduleRecordToFirestoreDoc(module, item, uid, profileId);
  const path = `users/${uid}/profiles/${profileId}/records/${payload.id}`;
  const ref = doc(db, 'users', uid, 'profiles', profileId, 'records', payload.id);

  try {
    let shouldUpdate = isEdit;
    if (isEdit) {
      const existingSnap = await getDoc(ref);
      shouldUpdate = existingSnap.exists();
    }

    if (shouldUpdate) {
      await updateDoc(ref, {
        fecha: payload.fecha,
        hora: payload.hora,
        title: payload.title,
        category: payload.category,
        status: payload.status,
        primaryAmount: payload.primaryAmount,
        secondaryAmount: payload.secondaryAmount,
        rateOrPlan: payload.rateOrPlan,
        metaLabel: payload.metaLabel,
        plannedDate: payload.plannedDate,
        actualDate: payload.actualDate,
        extraTag: payload.extraTag,
        notas: payload.notas,
        attachmentName: payload.attachmentName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function updateBudgetSpentInDb(
  uid: string,
  profileId: string,
  recordId: string,
  nextSpent: number,
  nextStatus: PresupuestoItem['estado']
): Promise<void> {
  const path = `users/${uid}/profiles/${profileId}/records/${recordId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'profiles', profileId, 'records', recordId), {
      secondaryAmount: Math.round(nextSpent * 100) / 100,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function togglePasivoPaidInDb(
  uid: string,
  profileId: string,
  item: PasivoItem,
  checked: boolean,
  today: string
): Promise<void> {
  const path = `users/${uid}/profiles/${profileId}/records/${item.id}`;
  const prevRemaining = item.montoRestante > 0 ? item.montoRestante : item.montoTotal;
  try {
    await updateDoc(doc(db, 'users', uid, 'profiles', profileId, 'records', item.id), {
      secondaryAmount: checked ? 0 : item._prevMontoRestante ?? item.montoTotal,
      status: checked ? 'Pagado' : 'Activo',
      actualDate: checked ? clampString(today, 20) : '',
      extraTag: checked ? clampString(String(prevRemaining), 40) : '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteRecordInDb(
  uid: string,
  profileId: string,
  recordId: string
): Promise<void> {
  const path = `users/${uid}/profiles/${profileId}/records/${recordId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'profiles', profileId, 'records', recordId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function clearProfileRecordsInDb(uid: string, profileId: string): Promise<void> {
  const path = `users/${uid}/profiles/${profileId}/records`;
  try {
    const q = query(
      collection(db, 'users', uid, 'profiles', profileId, 'records'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    for (let i = 0; i < snap.docs.length; i += BATCH_LIMIT) {
      const batch = writeBatch(db);
      snap.docs.slice(i, i + BATCH_LIMIT).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function batchCreateRecordsInDb(
  uid: string,
  profileId: string,
  entries: Array<{ module: DataModuleKey; item: AnyFinanceRecord }>
): Promise<void> {
  if (entries.length === 0) return;
  const path = `users/${uid}/profiles/${profileId}/records`;
  try {
    for (let i = 0; i < entries.length; i += BATCH_LIMIT) {
      const batch = writeBatch(db);
      entries.slice(i, i + BATCH_LIMIT).forEach(({ module, item }) => {
        const docPayload = moduleRecordToFirestoreDoc(module, item, uid, profileId);
        const ref = doc(db, 'users', uid, 'profiles', profileId, 'records', docPayload.id);
        batch.set(ref, {
          ...docPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveTemplateInDb(
  uid: string,
  profileId: string,
  template: AutofillTemplate,
  isEdit: boolean
): Promise<void> {
  const payload = sanitizeTemplateDoc(template, uid, profileId);
  const path = `users/${uid}/profiles/${profileId}/templates/${payload.id}`;
  const ref = doc(db, 'users', uid, 'profiles', profileId, 'templates', payload.id);

  try {
    let shouldUpdate = isEdit;
    if (isEdit) {
      const existingSnap = await getDoc(ref);
      shouldUpdate = existingSnap.exists();
    }

    if (shouldUpdate) {
      await updateDoc(ref, {
        name: payload.name,
        ruleAssetMin: payload.ruleAssetMin,
        ruleAssetMax: payload.ruleAssetMax,
        ruleLiabilityMin: payload.ruleLiabilityMin,
        ruleLiabilityMax: payload.ruleLiabilityMax,
        ruleTradingAssets: payload.ruleTradingAssets,
        ruleIncomeConcepts: payload.ruleIncomeConcepts,
        ruleBudgetCategories: payload.ruleBudgetCategories,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteTemplateInDb(
  uid: string,
  profileId: string,
  templateId: string
): Promise<void> {
  const path = `users/${uid}/profiles/${profileId}/templates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'profiles', profileId, 'templates', templateId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function importAppDataIntoProfile(
  uid: string,
  profileId: string,
  localData: AppData
): Promise<number> {
  const entries: Array<{ module: DataModuleKey; item: AnyFinanceRecord }> = [];
  (['presupuestos', 'activos', 'pasivos', 'patrimonios', 'trading', 'objetivos'] as DataModuleKey[]).forEach(
    (mod) => {
      localData[mod].forEach((item) => {
        entries.push({
          module: mod,
          item: { ...item, id: createUid(mod.slice(0, 3)) },
        });
      });
    }
  );
  await batchCreateRecordsInDb(uid, profileId, entries);
  return entries.length;
}
