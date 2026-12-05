import {
  browserLocalPersistence,
  browserSessionPersistence,
  getRedirectResult,
  inMemoryPersistence,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type GoogleAuthProvider,
  type User,
} from 'firebase/auth';

export type AuthVerificationStage =
  | 'idle'
  | 'checking_session'
  | 'opening_popup'
  | 'redirecting'
  | 'verifying_account'
  | 'loading_profiles'
  | 'ready';

export interface MappedAuthError {
  code: string;
  message: string;
  canOfferRedirect: boolean;
}

export interface VerificationResult {
  ok: boolean;
  error?: MappedAuthError;
}

export function extractAuthErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: string }).code || '');
  }
  return '';
}

export function mapGoogleAuthError(err: unknown, hostname?: string): MappedAuthError {
  const code = extractAuthErrorCode(err);
  const host =
    hostname !== undefined
      ? hostname
      : typeof window !== 'undefined'
        ? window.location.hostname
        : '';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code,
      message: 'Se cerró la ventana de Google antes de completar el enlace. Intenta de nuevo.',
      canOfferRedirect: true,
    };
  }
  if (code === 'auth/popup-blocked') {
    return {
      code,
      message:
        'Tu navegador bloqueó la ventana emergente de Google. Permite ventanas emergentes o usa el enlace en esta misma pestaña.',
      canOfferRedirect: true,
    };
  }
  if (code === 'auth/network-request-failed') {
    return {
      code,
      message:
        'Sin conexión a internet para validar tu cuenta de Google. Puedes continuar sin cuenta en modo navegador.',
      canOfferRedirect: false,
    };
  }
  if (code === 'auth/unauthorized-domain') {
    return {
      code,
      message: host
        ? `El dominio "${host}" no está autorizado en Firebase Authentication (Firebase Console → Authentication → Settings → Dominios autorizados). Mientras tanto puedes usar el modo navegador.`
        : 'Este dominio aún no está autorizado en Firebase Authentication.',
      canOfferRedirect: false,
    };
  }
  if (code === 'auth/operation-not-allowed') {
    return {
      code,
      message: 'El proveedor de Google no está habilitado en Firebase Authentication.',
      canOfferRedirect: false,
    };
  }
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return {
      code,
      message:
        'Este visor restringe las cookies de terceros. Usa Chrome/Safari/Edge o continúa sin cuenta en este navegador.',
      canOfferRedirect: false,
    };
  }
  if (code === 'auth/email-not-verified') {
    return {
      code,
      message:
        'Tu cuenta de Google no tiene el correo electrónico verificado. Verifica tu correo e intenta nuevamente.',
      canOfferRedirect: false,
    };
  }
  if (code === 'auth/account-bootstrap-timeout') {
    return {
      code,
      message:
        'La conexión con la nube tardó demasiado al cargar tus perfiles. Reintenta o continúa guardando en este navegador.',
      canOfferRedirect: false,
    };
  }

  return {
    code: code || 'auth/unknown',
    message: code
      ? `No se pudo enlazar tu cuenta de Google (${code}). Intenta nuevamente o usa el modo navegador.`
      : 'No se pudo enlazar tu cuenta de Google. Intenta nuevamente o usa el modo navegador.',
    canOfferRedirect: false,
  };
}

export function verifyGoogleAccountUser(
  user: Pick<User, 'uid' | 'emailVerified'> | null | undefined
): VerificationResult {
  if (!user || !user.uid) {
    return {
      ok: false,
      error: mapGoogleAuthError({ code: 'auth/unknown' }),
    };
  }
  if (user.emailVerified === false) {
    return {
      ok: false,
      error: mapGoogleAuthError({ code: 'auth/email-not-verified' }),
    };
  }
  return { ok: true };
}

/**
 * Configures the strongest persistence supported by the current browser/iframe context:
 * localStorage/IndexedDB -> sessionStorage -> in-memory fallback.
 */
export async function ensureBestAuthPersistence(authInstance: Auth): Promise<void> {
  const candidates = [browserLocalPersistence, browserSessionPersistence, inMemoryPersistence];
  for (const persistence of candidates) {
    try {
      await setPersistence(authInstance, persistence);
      return;
    } catch {
      // Try next persistence tier
    }
  }
}

export async function linkGoogleAccountWithPopup(
  authInstance: Auth,
  provider: GoogleAuthProvider
): Promise<User> {
  await ensureBestAuthPersistence(authInstance);
  const credential = await signInWithPopup(authInstance, provider);
  const verification = verifyGoogleAccountUser(credential.user);
  if (!verification.ok) {
    await signOut(authInstance).catch(() => {});
    const err = new Error(verification.error?.message || 'Cuenta no verificada') as Error & {
      code?: string;
    };
    err.code = verification.error?.code || 'auth/email-not-verified';
    throw err;
  }
  return credential.user;
}

export async function linkGoogleAccountWithRedirect(
  authInstance: Auth,
  provider: GoogleAuthProvider
): Promise<void> {
  await ensureBestAuthPersistence(authInstance);
  await signInWithRedirect(authInstance, provider);
}

export async function resolvePendingGoogleRedirect(authInstance: Auth): Promise<User | null> {
  const result = await getRedirectResult(authInstance);
  if (!result?.user) return null;
  const verification = verifyGoogleAccountUser(result.user);
  if (!verification.ok) {
    await signOut(authInstance).catch(() => {});
    const err = new Error(verification.error?.message || 'Cuenta no verificada') as Error & {
      code?: string;
    };
    err.code = verification.error?.code || 'auth/email-not-verified';
    throw err;
  }
  return result.user;
}

export async function signOutGoogleAccount(authInstance: Auth): Promise<void> {
  await signOut(authInstance);
}
