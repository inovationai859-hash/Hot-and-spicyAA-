import {
  getRedirectResult,
  type Auth,
  type GoogleAuthProvider,
  type UserCredential,
} from 'firebase/auth';

const PENDING_GOOGLE_REDIRECT_KEY = 'hs_pending_google_auth';
const PENDING_ADMIN_REDIRECT_KEY = 'hs_pending_admin_google_auth';
const REDIRECT_STATE_TTL_MS = 15 * 60 * 1000;

export interface PendingGoogleRedirectState {
  mode: 'signin' | 'signup';
  is18Plus: boolean;
  startedAt: number;
}

let cachedRedirectPromise: Promise<UserCredential | null> | null = null;
let cachedRedirectAuth: Auth | null = null;

export function getRedirectResultOnce(
  auth: Auth,
  getRedirectResultFn: (a: Auth) => Promise<UserCredential | null> = getRedirectResult
): Promise<UserCredential | null> {
  if (!cachedRedirectPromise || cachedRedirectAuth !== auth) {
    cachedRedirectAuth = auth;
    cachedRedirectPromise = getRedirectResultFn(auth).catch((err) => {
      cachedRedirectPromise = null;
      cachedRedirectAuth = null;
      throw err;
    });
  }
  return cachedRedirectPromise;
}

export function resetRedirectResultCacheForTests(): void {
  cachedRedirectPromise = null;
  cachedRedirectAuth = null;
}

function writeRedirectStorage(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage unavailability
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage unavailability
  }
}

function readRedirectStorage(key: string): string | null {
  try {
    const val = sessionStorage.getItem(key);
    if (val) return val;
  } catch {
    // Ignore storage unavailability
  }
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch {
    // Ignore storage unavailability
  }
  return null;
}

function removeRedirectStorage(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Ignore storage unavailability
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function savePendingAdminGoogleRedirect(): void {
  writeRedirectStorage(
    PENDING_ADMIN_REDIRECT_KEY,
    JSON.stringify({ startedAt: Date.now() })
  );
}

export function hasPendingAdminGoogleRedirect(): boolean {
  try {
    const raw = readRedirectStorage(PENDING_ADMIN_REDIRECT_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { startedAt?: number };
    if (
      typeof parsed.startedAt === 'number' &&
      Date.now() - parsed.startedAt > REDIRECT_STATE_TTL_MS
    ) {
      removeRedirectStorage(PENDING_ADMIN_REDIRECT_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function consumePendingAdminGoogleRedirect(): boolean {
  const present = hasPendingAdminGoogleRedirect();
  removeRedirectStorage(PENDING_ADMIN_REDIRECT_KEY);
  return present;
}

export function isMobileBrowserDevice(
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''
): boolean {
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(userAgent)) {
    return true;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    if (coarse && window.innerWidth <= 900) {
      return true;
    }
  }
  return false;
}

export function getFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code?: unknown }).code || '');
  }
  if (error instanceof Error) {
    const match = error.message.match(/auth\/[a-z0-9-]+/i);
    if (match) return match[0].toLowerCase();
  }
  return '';
}

export function shouldFallbackToGoogleRedirect(error: unknown, isMobile: boolean): boolean {
  const code = getFirebaseErrorCode(error);
  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/operation-not-supported-in-this-environment'
  ) {
    return true;
  }
  if (isMobile && code !== 'auth/network-request-failed') {
    return true;
  }
  return false;
}

export function savePendingGoogleRedirectState(mode: 'signin' | 'signup', is18Plus: boolean): void {
  const payload: PendingGoogleRedirectState = {
    mode,
    is18Plus,
    startedAt: Date.now(),
  };
  writeRedirectStorage(PENDING_GOOGLE_REDIRECT_KEY, JSON.stringify(payload));
}

export function consumePendingGoogleRedirectState(): PendingGoogleRedirectState | null {
  try {
    const raw = readRedirectStorage(PENDING_GOOGLE_REDIRECT_KEY);
    removeRedirectStorage(PENDING_GOOGLE_REDIRECT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingGoogleRedirectState>;
    if (
      typeof parsed.startedAt === 'number' &&
      Date.now() - parsed.startedAt > REDIRECT_STATE_TTL_MS
    ) {
      return null;
    }
    return {
      mode: parsed.mode === 'signup' ? 'signup' : 'signin',
      is18Plus: parsed.is18Plus !== false,
      startedAt: typeof parsed.startedAt === 'number' ? parsed.startedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export async function consumePopupOrRedirectFallback(params: {
  auth: Auth;
  provider: GoogleAuthProvider;
  popupPromise: Promise<UserCredential>;
  mode: 'signin' | 'signup';
  is18Plus: boolean;
  signInWithRedirectFn: (auth: Auth, provider: GoogleAuthProvider) => Promise<void>;
  isMobile?: boolean;
  target?: 'customer' | 'admin';
}): Promise<{ credential?: UserCredential; redirected?: boolean }> {
  const {
    auth,
    provider,
    popupPromise,
    mode,
    is18Plus,
    signInWithRedirectFn,
    isMobile = isMobileBrowserDevice(),
    target = 'customer',
  } = params;

  try {
    const credential = await popupPromise;
    return { credential };
  } catch (error) {
    if (shouldFallbackToGoogleRedirect(error, isMobile)) {
      if (target === 'admin') {
        savePendingAdminGoogleRedirect();
      } else {
        savePendingGoogleRedirectState(mode, is18Plus);
      }
      await signInWithRedirectFn(auth, provider);
      return { redirected: true };
    }
    throw error;
  }
}

export async function signInWithGoogleWithFallback(params: {
  auth: Auth;
  provider: GoogleAuthProvider;
  mode: 'signin' | 'signup';
  is18Plus: boolean;
  signInWithPopupFn: (auth: Auth, provider: GoogleAuthProvider) => Promise<UserCredential>;
  signInWithRedirectFn: (auth: Auth, provider: GoogleAuthProvider) => Promise<void>;
  isMobile?: boolean;
  target?: 'customer' | 'admin';
}): Promise<{ credential?: UserCredential; redirected?: boolean }> {
  const {
    auth,
    provider,
    mode,
    is18Plus,
    signInWithPopupFn,
    signInWithRedirectFn,
    isMobile = isMobileBrowserDevice(),
    target = 'customer',
  } = params;

  const popupPromise = signInWithPopupFn(auth, provider);
  return consumePopupOrRedirectFallback({
    auth,
    provider,
    popupPromise,
    mode,
    is18Plus,
    signInWithRedirectFn,
    isMobile,
    target,
  });
}
