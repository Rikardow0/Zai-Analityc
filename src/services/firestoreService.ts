import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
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

const BATCH_LIMIT = 400;

export async function ensureUserAndDefaultProfile(user: User): Promise<{
  account: UserAccount;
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
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid,
        displayName,
        email,
        photoURL,
        activeProfileId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = userSnap.data() as Partial<UserAccount>;
      activeProfileId = typeof existing.activeProfileId === 'string' ? existing.activeProfileId : '';
      if (
        existing.displayName !== displayName ||
        existing.email !== email ||
        (existing.photoURL || '') !== photoURL
      ) {
        await updateDoc(userRef, {
          displayName,
          email,
          photoURL,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  const profilesPath = `users/${uid}/profiles`;
  const profilesQuery = query(collection(db, 'users', uid, 'profiles'), where('ownerId', '==', uid));

  let profileIds: string[] = [];
  try {
    const snap = await getDocs(profilesQuery);
    profileIds = snap.docs.map((d) => d.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, profilesPath);
  }

  if (profileIds.length === 0) {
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

    // Seed starter records & default autofill templates into the new personal profile
    await seedProfileStarterData(uid, defaultProfile.id);

    activeProfileId = defaultProfile.id;
    try {
      await updateDoc(userRef, {
        activeProfileId,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, userPath);
    }
  } else if (!activeProfileId || !profileIds.includes(activeProfileId)) {
    activeProfileId = profileIds[0];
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
    activeProfileId,
  };
}

async function seedProfileStarterData(uid: string, profileId: string): Promise<void> {
  const seed = createSeedData();
  const entries: Array<{ module: DataModuleKey; item: AnyFinanceRecord }> = [];
  (['presupuestos', 'activos', 'pasivos', 'patrimonios', 'trading', 'objetivos'] as DataModuleKey[]).forEach(
    (mod) => {
      seed[mod].forEach((item) => {
        entries.push({ module: mod, item });
      });
    }
  );

  await batchCreateRecordsInDb(uid, profileId, entries);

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

export function subscribeUserAccount(
  uid: string,
  onData: (account: UserAccount | null) => void,
  onError?: (err: unknown) => void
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
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeProfiles(
  uid: string,
  onData: (profiles: FinancialProfile[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `users/${uid}/profiles`;
  const q = query(collection(db, 'users', uid, 'profiles'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const raw = d.data() as Partial<FinancialProfile>;
          return sanitizeProfileInput({
            id: d.id,
            ownerId: raw.ownerId || uid,
            name: raw.name || 'Perfil',
            profileType: (raw.profileType as ProfileType) || 'Personal',
            currencyCode: (raw.currencyCode as CurrencyCode) || 'USD',
            monthlyIncomeGoal: typeof raw.monthlyIncomeGoal === 'number' ? raw.monthlyIncomeGoal : 0,
            bananaNotes: typeof raw.bananaNotes === 'string' ? raw.bananaNotes : '',
          });
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeProfileRecords(
  uid: string,
  profileId: string,
  onData: (data: AppData) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `users/${uid}/profiles/${profileId}/records`;
  const q = query(
    collection(db, 'users', uid, 'profiles', profileId, 'records'),
    where('ownerId', '==', uid),
    where('profileId', '==', profileId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const docs: FinancialRecordDoc[] = snap.docs.map((d) => d.data() as FinancialRecordDoc);
      // Sort newest date first for consistent display
      docs.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
      onData(firestoreDocsToAppData(docs));
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeProfileTemplates(
  uid: string,
  profileId: string,
  onData: (templates: AutofillTemplate[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `users/${uid}/profiles/${profileId}/templates`;
  const q = query(
    collection(db, 'users', uid, 'profiles', profileId, 'templates'),
    where('ownerId', '==', uid),
    where('profileId', '==', profileId)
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
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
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

  // Provision default autofill templates for the new profile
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
  // IMPORTANT: Delete child records & templates FIRST while parent profile still exists
  // so `ownsParentProfile(uid, profileId)` evaluates to true in security rules.
  await clearProfileRecordsInDb(uid, profileId);

  const templatesPath = `users/${uid}/profiles/${profileId}/templates`;
  try {
    const tplQuery = query(
      collection(db, 'users', uid, 'profiles', profileId, 'templates'),
      where('ownerId', '==', uid),
      where('profileId', '==', profileId)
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
    if (isEdit) {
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
      where('profileId', '==', profileId)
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
    if (isEdit) {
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
