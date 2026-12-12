import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, googleProvider, trackEvent } from '../firebase';
import type { CurrencyCode, FinancialProfile, ProfileType, UserAccount } from '../types/finance';
import {
  linkGoogleAccountWithPopup,
  linkGoogleAccountWithRedirect,
  mapGoogleAuthError,
  resolvePendingGoogleRedirect,
  signOutGoogleAccount,
  verifyGoogleAccountUser,
  type AuthVerificationStage,
} from '../services/authService';
import {
  createProfileInDb,
  deleteProfileInDb,
  ensureUserAndDefaultProfile,
  setActiveProfileInDb,
  subscribeProfiles,
  subscribeUserAccount,
  updateProfileBananaNotesInDb,
  updateProfileInDb,
} from '../services/firestoreService';
import {
  createLocalProfile,
  deleteLocalProfile,
  ensureLocalWorkspace,
  getSavedLocalModeFlag,
  setLocalActiveProfile,
  setSavedLocalModeFlag,
  updateLocalBananaNotes,
  updateLocalProfile,
  type StorageMode,
} from '../services/localWorkspaceService';

interface FirebaseContextValue {
  user: User | null;
  storageMode: StorageMode;
  authReady: boolean;
  authStage: AuthVerificationStage;
  initializingAccount: boolean;
  signingIn: boolean;
  authError: string | null;
  authErrorCode: string | null;
  canOfferRedirect: boolean;
  bootstrapError: string | null;
  userAccount: UserAccount | null;
  profiles: FinancialProfile[];
  activeProfile: FinancialProfile | null;
  signInWithGoogle: () => Promise<void>;
  signInWithGoogleRedirect: () => Promise<void>;
  cancelSignIn: () => void;
  enterLocalMode: () => void;
  exitLocalMode: () => void;
  retryAccountSetup: () => void;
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
  updateProfileBananaNotes: (profileId: string, notes: string) => Promise<void>;
  deleteProfile: (profileId: string) => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

const REDIRECT_PENDING_KEY = 'zai_google_redirect_pending';

function isRedirectPending(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(REDIRECT_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

function setRedirectPending(pending: boolean): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (pending) {
      sessionStorage.setItem(REDIRECT_PENDING_KEY, '1');
    } else {
      sessionStorage.removeItem(REDIRECT_PENDING_KEY);
    }
  } catch {
    // Ignore sessionStorage errors in restricted iframes
  }
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialLocalMode = getSavedLocalModeFlag();
  const [user, setUser] = useState<User | null>(null);
  const [localModeActive, setLocalModeActive] = useState<boolean>(initialLocalMode);
  const [authReady, setAuthReady] = useState<boolean>(initialLocalMode);
  const [authStage, setAuthStage] = useState<AuthVerificationStage>(
    initialLocalMode ? 'ready' : 'checking_session'
  );
  const [initializingAccount, setInitializingAccount] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const [canOfferRedirect, setCanOfferRedirect] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [profiles, setProfiles] = useState<FinancialProfile[]>(() =>
    getSavedLocalModeFlag() ? ensureLocalWorkspace().profiles : []
  );
  const [localActiveProfileId, setLocalActiveProfileId] = useState<string>(() =>
    getSavedLocalModeFlag() ? ensureLocalWorkspace().activeProfileId : ''
  );

  const signingInRef = useRef(false);
  const userRef = useRef<User | null>(null);
  const lastUidRef = useRef<string | null>(null);
  userRef.current = user;

  const storageMode: StorageMode = user ? 'cloud' : localModeActive ? 'local' : 'none';

  const applyAuthenticatedUser = useCallback((firebaseUser: User) => {
    const verification = verifyGoogleAccountUser(firebaseUser);
    if (!verification.ok) {
      setAuthError(verification.error?.message || 'Cuenta no verificada.');
      setAuthErrorCode(verification.error?.code || 'auth/email-not-verified');
      setCanOfferRedirect(false);
      void signOutGoogleAccount(auth).catch(() => {});
      setUser(null);
      lastUidRef.current = null;
      setInitializingAccount(false);
      setAuthStage('idle');
      return;
    }

    const isDifferentUser = lastUidRef.current !== firebaseUser.uid;
    lastUidRef.current = firebaseUser.uid;
    setSavedLocalModeFlag(false);
    setLocalModeActive(false);
    setAuthError(null);
    setAuthErrorCode(null);
    setCanOfferRedirect(false);
    setBootstrapError(null);

    if (isDifferentUser) {
      setInitializingAccount(true);
      setAuthStage('loading_profiles');
    }
    setUser(firebaseUser);
  }, []);

  // 1. Auth session observer + pending redirect resolver (only runs getRedirectResult when a redirect was initiated)
  useEffect(() => {
    let settled = false;
    let active = true;

    if (isRedirectPending()) {
      setRedirectPending(false);
      void resolvePendingGoogleRedirect(auth)
        .then((redirectUser) => {
          if (!active || !redirectUser) return;
          settled = true;
          applyAuthenticatedUser(redirectUser);
          setAuthReady(true);
        })
        .catch((err) => {
          if (!active) return;
          console.error('Google redirect auth error:', err);
          const mapped = mapGoogleAuthError(err);
          setAuthError(mapped.message);
          setAuthErrorCode(mapped.code);
          setCanOfferRedirect(mapped.canOfferRedirect);
        });
    }

    const fallbackTimer = window.setTimeout(() => {
      if (!settled && active) {
        settled = true;
        setAuthReady(true);
        setAuthStage((prev) => (prev === 'checking_session' ? 'idle' : prev));
      }
    }, 1800);

    const unsub = onAuthStateChanged(
      auth,
      (firebaseUser) => {
        if (!active) return;
        settled = true;
        window.clearTimeout(fallbackTimer);

        if (firebaseUser) {
          applyAuthenticatedUser(firebaseUser);
        } else {
          lastUidRef.current = null;
          setUser(null);
          setUserAccount(null);
          setInitializingAccount(false);
          setBootstrapError(null);

          if (getSavedLocalModeFlag()) {
            const ws = ensureLocalWorkspace();
            setLocalModeActive(true);
            setProfiles(ws.profiles);
            setLocalActiveProfileId(ws.activeProfileId);
            setAuthStage('ready');
          } else {
            setProfiles([]);
            setLocalActiveProfileId('');
            setAuthStage('idle');
          }
        }
        setAuthReady(true);
      },
      (err) => {
        if (!active) return;
        settled = true;
        window.clearTimeout(fallbackTimer);
        console.error('onAuthStateChanged error:', err);
        const mapped = mapGoogleAuthError(err);
        setAuthError(mapped.message);
        setAuthErrorCode(mapped.code);
        setCanOfferRedirect(mapped.canOfferRedirect);
        setAuthStage('idle');
        setAuthReady(true);
      }
    );

    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, [applyAuthenticatedUser]);

  // 2. Cloud Firestore account & profiles bootstrap keyed strictly on userUid
  const userUid = user?.uid ?? null;

  useEffect(() => {
    const currentUser = userRef.current;
    if (!authReady || !userUid || !currentUser) return;

    let cancelled = false;
    let unsubAccount: (() => void) | null = null;
    let unsubProfiles: (() => void) | null = null;

    setInitializingAccount(true);
    setBootstrapError(null);
    setAuthStage('loading_profiles');

    void (async () => {
      try {
        const { account, profiles: initialProfiles, activeProfileId } =
          await ensureUserAndDefaultProfile(currentUser);
        if (cancelled) return;

        setUserAccount(account);
        setProfiles(initialProfiles);
        setLocalActiveProfileId(activeProfileId);
        setInitializingAccount(false);
        setBootstrapError(null);
        setAuthStage('ready');

        unsubAccount = subscribeUserAccount(
          userUid,
          (acc) => {
            if (cancelled) return;
            if (acc) {
              setUserAccount(acc);
              if (acc.activeProfileId) {
                setLocalActiveProfileId(acc.activeProfileId);
              }
            }
          },
          (err) => {
            if (!cancelled) {
              console.error('Account subscription error:', err);
              setBootstrapError(
                'Se interrumpió la sincronización en tiempo real de tu cuenta. Puedes reintentar o continuar en modo navegador.'
              );
            }
          }
        );

        unsubProfiles = subscribeProfiles(
          userUid,
          (list) => {
            if (cancelled) return;
            if (list.length > 0) {
              setProfiles(list);
            }
          },
          (err) => {
            if (!cancelled) {
              console.error('Profiles subscription error:', err);
              setBootstrapError(
                'No se pudieron sincronizar tus perfiles en tiempo real. Puedes reintentar o continuar en modo navegador.'
              );
            }
          }
        );
      } catch (err) {
        if (!cancelled) {
          console.error('Account bootstrap error:', err);
          setInitializingAccount(false);
          setAuthStage('idle');
          const raw = err instanceof Error ? err.message : String(err);
          const lower = raw.toLowerCase();
          if (lower.includes('timeout') || lower.includes('espera')) {
            setBootstrapError(
              'La nube tardó demasiado en responder al cargar tus perfiles. Reintenta o continúa guardando en este navegador.'
            );
          } else if (lower.includes('unavailable') || lower.includes('offline')) {
            setBootstrapError(
              'No se pudo establecer conexión estable con Cloud Firestore (red o proxy temporalmente inestable). Reintenta o continúa en modo navegador.'
            );
          } else if (lower.includes('permission') || lower.includes('insufficient')) {
            setBootstrapError(
              'Firestore rechazó el acceso inicial para tu cuenta. Reintenta, cambia de cuenta o continúa en modo navegador.'
            );
          } else {
            setBootstrapError(
              'No se pudieron cargar tus perfiles desde la nube. Reintenta o continúa guardando en este navegador.'
            );
          }
        }
      }
    })();

    return () => {
      cancelled = true;
      if (unsubAccount) unsubAccount();
      if (unsubProfiles) unsubProfiles();
    };
  }, [authReady, userUid, retryNonce]);

  const activeProfile = useMemo(() => {
    if (profiles.length === 0) return null;
    const preferredId =
      storageMode === 'cloud'
        ? userAccount?.activeProfileId || localActiveProfileId
        : localActiveProfileId;
    return profiles.find((p) => p.id === preferredId) || profiles[0];
  }, [profiles, storageMode, userAccount?.activeProfileId, localActiveProfileId]);

  const signInWithGoogle = useCallback(async () => {
    if (signingInRef.current) return;
    signingInRef.current = true;
    setSigningIn(true);
    setAuthError(null);
    setAuthErrorCode(null);
    setCanOfferRedirect(false);
    setBootstrapError(null);
    setAuthStage('opening_popup');

    try {
      const linkedUser = await linkGoogleAccountWithPopup(auth, googleProvider);
      setAuthStage('verifying_account');
      applyAuthenticatedUser(linkedUser);
    } catch (err) {
      console.error('Google Sign-In popup error:', err);
      const mapped = mapGoogleAuthError(err);
      setAuthError(mapped.message);
      setAuthErrorCode(mapped.code);
      setCanOfferRedirect(mapped.canOfferRedirect);
      setAuthStage(localModeActive ? 'ready' : 'idle');
    } finally {
      signingInRef.current = false;
      setSigningIn(false);
    }
  }, [applyAuthenticatedUser, localModeActive]);

  const signInWithGoogleRedirect = useCallback(async () => {
    signingInRef.current = true;
    setSigningIn(true);
    setAuthError(null);
    setAuthErrorCode(null);
    setCanOfferRedirect(false);
    setAuthStage('redirecting');

    try {
      setRedirectPending(true);
      await linkGoogleAccountWithRedirect(auth, googleProvider);
    } catch (err) {
      setRedirectPending(false);
      console.error('Google Sign-In redirect error:', err);
      const mapped = mapGoogleAuthError(err);
      setAuthError(mapped.message);
      setAuthErrorCode(mapped.code);
      setCanOfferRedirect(mapped.canOfferRedirect);
      setAuthStage(localModeActive ? 'ready' : 'idle');
      signingInRef.current = false;
      setSigningIn(false);
    }
  }, [localModeActive]);

  const cancelSignIn = useCallback(() => {
    signingInRef.current = false;
    setSigningIn(false);
    setAuthStage(localModeActive ? 'ready' : 'idle');
  }, [localModeActive]);

  const enterLocalMode = useCallback(() => {
    signingInRef.current = false;
    setSigningIn(false);
    setAuthError(null);
    setAuthErrorCode(null);
    setCanOfferRedirect(false);
    setBootstrapError(null);
    setInitializingAccount(false);

    if (auth.currentUser) {
      void signOutGoogleAccount(auth).catch(() => {});
    }

    lastUidRef.current = null;
    setUser(null);
    setUserAccount(null);
    setSavedLocalModeFlag(true);
    const ws = ensureLocalWorkspace();
    setLocalModeActive(true);
    setProfiles(ws.profiles);
    setLocalActiveProfileId(ws.activeProfileId);
    setAuthReady(true);
    setAuthStage('ready');
  }, []);

  const exitLocalMode = useCallback(() => {
    setSavedLocalModeFlag(false);
    setLocalModeActive(false);
    setProfiles([]);
    setLocalActiveProfileId('');
    setAuthError(null);
    setAuthErrorCode(null);
    setBootstrapError(null);
    setAuthStage('idle');
  }, []);

  const retryAccountSetup = useCallback(() => {
    setBootstrapError(null);
    setRetryNonce((n) => n + 1);
  }, []);

  const signOutUser = useCallback(async () => {
    signingInRef.current = false;
    setSigningIn(false);
    setAuthError(null);
    setAuthErrorCode(null);
    setCanOfferRedirect(false);
    setBootstrapError(null);
    setSavedLocalModeFlag(false);
    setLocalModeActive(false);
    lastUidRef.current = null;
    if (auth.currentUser) {
      await signOutGoogleAccount(auth);
    } else {
      setUser(null);
      setUserAccount(null);
      setProfiles([]);
      setLocalActiveProfileId('');
      setAuthStage('idle');
    }
  }, []);

  const switchProfile = useCallback(
    async (profileId: string) => {
      setLocalActiveProfileId(profileId);
      if (storageMode === 'cloud' && userUid) {
        await setActiveProfileInDb(userUid, profileId);
      } else if (storageMode === 'local') {
        setLocalActiveProfile(profileId);
      }
    },
    [storageMode, userUid]
  );

  const createProfile = useCallback(
    async (input: {
      name: string;
      profileType: ProfileType;
      currencyCode: CurrencyCode;
      monthlyIncomeGoal: number;
    }) => {
      if (storageMode === 'cloud' && userUid) {
        const created = await createProfileInDb(userUid, input);
        setProfiles((prev) =>
          [...prev.filter((p) => p.id !== created.id), created].sort((a, b) =>
            a.name.localeCompare(b.name, 'es')
          )
        );
        setLocalActiveProfileId(created.id);
        trackEvent('elemento_creado', {
          modulo: 'perfiles',
          tipo: input.profileType,
          moneda: input.currencyCode,
          modo: 'cloud',
        });
        return created;
      }
      if (storageMode === 'local') {
        const { created, profiles: nextProfiles } = createLocalProfile(input);
        setProfiles(nextProfiles);
        setLocalActiveProfileId(created.id);
        trackEvent('elemento_creado', {
          modulo: 'perfiles',
          tipo: input.profileType,
          moneda: input.currencyCode,
          modo: 'local',
        });
        return created;
      }
      throw new Error('Sesión no iniciada');
    },
    [storageMode, userUid]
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
      if (storageMode === 'cloud' && userUid) {
        await updateProfileInDb(userUid, profileId, input);
        trackEvent('elemento_modificado', {
          modulo: 'perfiles',
          tipo: input.profileType,
          moneda: input.currencyCode,
          modo: 'cloud',
        });
        return;
      }
      if (storageMode === 'local') {
        const nextProfiles = updateLocalProfile(profileId, input);
        setProfiles(nextProfiles);
        trackEvent('elemento_modificado', {
          modulo: 'perfiles',
          tipo: input.profileType,
          moneda: input.currencyCode,
          modo: 'local',
        });
        return;
      }
      throw new Error('Sesión no iniciada');
    },
    [storageMode, userUid]
  );

  const updateProfileBananaNotes = useCallback(
    async (profileId: string, notes: string) => {
      if (storageMode === 'cloud' && userUid) {
        await updateProfileBananaNotesInDb(userUid, profileId, notes);
        trackEvent('elemento_modificado', { modulo: 'notas', modo: 'cloud' });
        return;
      }
      if (storageMode === 'local') {
        const nextProfiles = updateLocalBananaNotes(profileId, notes);
        setProfiles(nextProfiles);
        trackEvent('elemento_modificado', { modulo: 'notas', modo: 'local' });
      }
    },
    [storageMode, userUid]
  );

  const deleteProfile = useCallback(
    async (profileId: string) => {
      if (storageMode === 'cloud' && userUid) {
        const remaining = profiles.filter((p) => p.id !== profileId);
        if (remaining.length === 0) {
          throw new Error('Debes conservar al menos un perfil financiero.');
        }
        const nextActiveId =
          activeProfile?.id === profileId ? remaining[0].id : activeProfile?.id || remaining[0].id;
        await deleteProfileInDb(userUid, profileId, nextActiveId);
        setLocalActiveProfileId(nextActiveId);
        return;
      }
      if (storageMode === 'local') {
        const { profiles: nextProfiles, activeProfileId: nextActive } =
          deleteLocalProfile(profileId);
        setProfiles(nextProfiles);
        setLocalActiveProfileId(nextActive);
        return;
      }
      throw new Error('Sesión no iniciada');
    },
    [storageMode, userUid, profiles, activeProfile]
  );

  const value = useMemo<FirebaseContextValue>(
    () => ({
      user,
      storageMode,
      authReady,
      authStage,
      initializingAccount,
      signingIn,
      authError,
      authErrorCode,
      canOfferRedirect,
      bootstrapError,
      userAccount,
      profiles,
      activeProfile,
      signInWithGoogle,
      signInWithGoogleRedirect,
      cancelSignIn,
      enterLocalMode,
      exitLocalMode,
      retryAccountSetup,
      signOutUser,
      switchProfile,
      createProfile,
      updateProfile,
      updateProfileBananaNotes,
      deleteProfile,
    }),
    [
      user,
      storageMode,
      authReady,
      authStage,
      initializingAccount,
      signingIn,
      authError,
      authErrorCode,
      canOfferRedirect,
      bootstrapError,
      userAccount,
      profiles,
      activeProfile,
      signInWithGoogle,
      signInWithGoogleRedirect,
      cancelSignIn,
      enterLocalMode,
      exitLocalMode,
      retryAccountSetup,
      signOutUser,
      switchProfile,
      createProfile,
      updateProfile,
      updateProfileBananaNotes,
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
