import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import type { CurrencyCode, FinancialProfile, ProfileType, UserAccount } from '../types/finance';
import {
  createProfileInDb,
  deleteProfileInDb,
  ensureUserAndDefaultProfile,
  setActiveProfileInDb,
  subscribeProfiles,
  subscribeUserAccount,
  updateProfileInDb,
} from '../services/firestoreService';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  initializingAccount: boolean;
  signingIn: boolean;
  authError: string | null;
  userAccount: UserAccount | null;
  profiles: FinancialProfile[];
  activeProfile: FinancialProfile | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  switchProfile: (profileId: string) => Promise<void>;
  createProfile: (input: {
    name: string;
    profileType: ProfileType;
    currencyCode: CurrencyCode;
    monthlyIncomeGoal: number;
  }) => Promise<FinancialProfile>;
  updateProfile: (
    profileId: string,
    input: {
      name: string;
      profileType: ProfileType;
      currencyCode: CurrencyCode;
      monthlyIncomeGoal: number;
    }
  ) => Promise<void>;
  deleteProfile: (profileId: string) => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

function mapAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Se cerró la ventana de Google antes de completar el acceso.';
  }
  if (code === 'auth/popup-blocked') {
    return 'El navegador bloqueó la ventana de Google. Habilita ventanas emergentes e intenta nuevamente.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Sin conexión a internet. Conéctate para iniciar sesión con tu cuenta de Google.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return host
      ? `El dominio "${host}" aún no está autorizado en Firebase Authentication (Configuración → Dominios autorizados).`
      : 'Este dominio aún no está autorizado en Firebase Authentication.';
  }
  return 'No se pudo iniciar sesión con Google. Intenta nuevamente.';
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [initializingAccount, setInitializingAccount] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [profiles, setProfiles] = useState<FinancialProfile[]>([]);
  const [localActiveProfileId, setLocalActiveProfileId] = useState<string>('');

  // Re-throw Firestore errors during render so ErrorBoundary catches them cleanly
  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    let settled = false;
    const fallbackTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        setAuthReady(true);
      }
    }, 4000);

    const unsub = onAuthStateChanged(
      auth,
      (firebaseUser) => {
        settled = true;
        window.clearTimeout(fallbackTimer);
        setUser(firebaseUser);
        setAuthReady(true);
        if (!firebaseUser) {
          setUserAccount(null);
          setProfiles([]);
          setLocalActiveProfileId('');
          setInitializingAccount(false);
        }
      },
      (err) => {
        settled = true;
        window.clearTimeout(fallbackTimer);
        setAuthError(mapAuthError(err));
        setAuthReady(true);
      }
    );
    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;

    let cancelled = false;
    let unsubAccount: (() => void) | null = null;
    let unsubProfiles: (() => void) | null = null;

    setInitializingAccount(true);

    void (async () => {
      try {
        const { account, activeProfileId } = await ensureUserAndDefaultProfile(user);
        if (cancelled) return;
        setUserAccount(account);
        setLocalActiveProfileId(activeProfileId);

        unsubAccount = subscribeUserAccount(
          user.uid,
          (acc) => {
            if (cancelled) return;
            setUserAccount(acc);
            if (acc?.activeProfileId) {
              setLocalActiveProfileId(acc.activeProfileId);
            }
          },
          (err) => {
            if (!cancelled) setFatalError(err instanceof Error ? err : new Error(String(err)));
          }
        );

        unsubProfiles = subscribeProfiles(
          user.uid,
          (list) => {
            if (cancelled) return;
            setProfiles(list);
            setInitializingAccount(false);
          },
          (err) => {
            if (!cancelled) setFatalError(err instanceof Error ? err : new Error(String(err)));
          }
        );
      } catch (err) {
        if (!cancelled) {
          setInitializingAccount(false);
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    })();

    return () => {
      cancelled = true;
      if (unsubAccount) unsubAccount();
      if (unsubProfiles) unsubProfiles();
    };
  }, [authReady, user]);

  const activeProfile = useMemo(() => {
    if (profiles.length === 0) return null;
    const preferredId = userAccount?.activeProfileId || localActiveProfileId;
    return profiles.find((p) => p.id === preferredId) || profiles[0];
  }, [profiles, userAccount?.activeProfileId, localActiveProfileId]);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const switchProfile = useCallback(
    async (profileId: string) => {
      if (!user) return;
      setLocalActiveProfileId(profileId);
      await setActiveProfileInDb(user.uid, profileId);
    },
    [user]
  );

  const createProfile = useCallback(
    async (input: {
      name: string;
      profileType: ProfileType;
      currencyCode: CurrencyCode;
      monthlyIncomeGoal: number;
    }) => {
      if (!user) throw new Error('Sesión no iniciada');
      const created = await createProfileInDb(user.uid, input);
      setLocalActiveProfileId(created.id);
      return created;
    },
    [user]
  );

  const updateProfile = useCallback(
    async (
      profileId: string,
      input: {
        name: string;
        profileType: ProfileType;
        currencyCode: CurrencyCode;
        monthlyIncomeGoal: number;
      }
    ) => {
      if (!user) throw new Error('Sesión no iniciada');
      await updateProfileInDb(user.uid, profileId, input);
    },
    [user]
  );

  const deleteProfile = useCallback(
    async (profileId: string) => {
      if (!user) throw new Error('Sesión no iniciada');
      const remaining = profiles.filter((p) => p.id !== profileId);
      if (remaining.length === 0) {
        throw new Error('Debes conservar al menos un perfil financiero.');
      }
      const nextActiveId =
        activeProfile?.id === profileId ? remaining[0].id : activeProfile?.id || remaining[0].id;
      await deleteProfileInDb(user.uid, profileId, nextActiveId);
      setLocalActiveProfileId(nextActiveId);
    },
    [user, profiles, activeProfile]
  );

  const value = useMemo<FirebaseContextValue>(
    () => ({
      user,
      authReady,
      initializingAccount,
      signingIn,
      authError,
      userAccount,
      profiles,
      activeProfile,
      signInWithGoogle,
      signOutUser,
      switchProfile,
      createProfile,
      updateProfile,
      deleteProfile,
    }),
    [
      user,
      authReady,
      initializingAccount,
      signingIn,
      authError,
      userAccount,
      profiles,
      activeProfile,
      signInWithGoogle,
      signOutUser,
      switchProfile,
      createProfile,
      updateProfile,
      deleteProfile,
    ]
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase debe usarse dentro de FirebaseProvider');
  }
  return ctx;
}
