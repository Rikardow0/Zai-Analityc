import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAnalytics, isSupported, logEvent, type Analytics } from 'firebase/analytics';
import {
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  initializeAuth,
  inMemoryPersistence,
  type Auth,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseAppletConfig from '../firebase-applet-config.json';

export const firebaseConfig = {
  ...firebaseAppletConfig,
  measurementId: 'PEGA_AQUI_EL_G_DE_ESTA_APP',
};

export const firebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

let analyticsInstance: Analytics | null = null;

function isConfiguredMeasurementId(id: string | undefined): boolean {
  const value = (id ?? '').trim();
  return value.length > 0 && value !== 'PEGA_AQUI_EL_G_DE_ESTA_APP';
}

export const analyticsReady: Promise<Analytics | null> = (async () => {
  if (typeof window === 'undefined') return null;
  try {
    const supported = await isSupported();
    if (!supported || !isConfiguredMeasurementId(firebaseConfig.measurementId)) {
      return null;
    }
    analyticsInstance = getAnalytics(firebaseApp);
    logEvent(analyticsInstance, 'app_abierta', { origen: 'EnCeros' });
    return analyticsInstance;
  } catch {
    return null;
  }
})();

export function trackEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>
): void {
  if (typeof window === 'undefined') return;
  const emit = (instance: Analytics | null) => {
    if (!instance) return;
    try {
      logEvent(instance, eventName, params);
    } catch {
      // Ignore analytics failures (e.g. ad blockers or restricted environments)
    }
  };
  if (analyticsInstance) {
    emit(analyticsInstance);
    return;
  }
  void analyticsReady.then(emit);
}

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      firebaseApp,
      {
        experimentalForceLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
  }
}

function createAuthInstance(): Auth {
  try {
    return getAuth(firebaseApp);
  } catch {
    return initializeAuth(firebaseApp, {
      persistence: inMemoryPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  }
}

// Connect explicitly to the provisioned named Firestore database with forced long-polling.
export const db = createFirestoreInstance();
export const auth = createAuthInstance();

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export function createFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): Error {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  const serialized = JSON.stringify(errInfo);
  console.error('Firestore Error: ', serialized);
  return new Error(serialized);
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  throw createFirestoreError(error, operationType, path);
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
    // Other errors (like permission-denied on test/connection) are expected with default-deny rules.
  }
}

if (typeof window !== 'undefined' && typeof navigator !== 'undefined' && !navigator.onLine) {
  window.addEventListener(
    'online',
    () => {
      void testConnection();
    },
    { once: true }
  );
} else {
  void testConnection();
}
