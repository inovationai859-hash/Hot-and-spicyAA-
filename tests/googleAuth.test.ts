import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Auth, GoogleAuthProvider, UserCredential } from 'firebase/auth';
import {
  isMobileBrowserDevice,
  getFirebaseErrorCode,
  shouldFallbackToGoogleRedirect,
  savePendingGoogleRedirectState,
  consumePendingGoogleRedirectState,
  consumePopupOrRedirectFallback,
  signInWithGoogleWithFallback,
} from '../src/lib/googleAuth';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('Google Sign-In Redirect Fallback Helpers', () => {
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('detects mobile user agents and desktop user agents accurately', () => {
    expect(
      isMobileBrowserDevice(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
      )
    ).toBe(true);
    expect(
      isMobileBrowserDevice(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
      )
    ).toBe(true);
    expect(
      isMobileBrowserDevice(
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
      )
    ).toBe(false);
  });

  it('extracts Firebase auth error codes from objects and error messages', () => {
    expect(getFirebaseErrorCode({ code: 'auth/popup-blocked' })).toBe('auth/popup-blocked');
    expect(getFirebaseErrorCode(new Error('Firebase: Error (auth/popup-closed-by-user).'))).toBe(
      'auth/popup-closed-by-user'
    );
    expect(getFirebaseErrorCode(new Error('Unknown failure'))).toBe('');
  });

  it('triggers redirect fallback on auth/popup-blocked and mobile popup failures, but not desktop dismiss or network failure', () => {
    expect(shouldFallbackToGoogleRedirect({ code: 'auth/popup-blocked' }, false)).toBe(true);
    expect(
      shouldFallbackToGoogleRedirect({ code: 'auth/operation-not-supported-in-this-environment' }, false)
    ).toBe(true);
    expect(shouldFallbackToGoogleRedirect({ code: 'auth/popup-closed-by-user' }, false)).toBe(false);
    expect(shouldFallbackToGoogleRedirect({ code: 'auth/cancelled-popup-request' }, false)).toBe(true);
    expect(shouldFallbackToGoogleRedirect({ code: 'auth/popup-closed-by-user' }, true)).toBe(true);
    expect(shouldFallbackToGoogleRedirect({ code: 'auth/cancelled-popup-request' }, true)).toBe(true);
    expect(shouldFallbackToGoogleRedirect({ code: 'auth/network-request-failed' }, true)).toBe(false);
  });

  it('persists and consumes pending redirect state once within the 15-minute TTL', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-22T10:00:00.000Z'));

    savePendingGoogleRedirectState('signup', true);
    const consumed = consumePendingGoogleRedirectState();
    expect(consumed).toEqual({
      mode: 'signup',
      is18Plus: true,
      startedAt: Date.now(),
    });
    // One-time read removes entry immediately
    expect(consumePendingGoogleRedirectState()).toBeNull();

    // Expired entry after 16 minutes returns null
    savePendingGoogleRedirectState('signin', false);
    vi.setSystemTime(new Date('2026-11-22T10:16:00.000Z'));
    expect(consumePendingGoogleRedirectState()).toBeNull();
  });

  it('returns popup credential directly on desktop when popup succeeds', async () => {
    const fakeAuth = {} as Auth;
    const fakeProvider = {} as GoogleAuthProvider;
    const fakeCredential = { user: { uid: 'g-1' } } as unknown as UserCredential;

    const popupSpy = vi.fn().mockResolvedValue(fakeCredential);
    const redirectSpy = vi.fn().mockResolvedValue(undefined);

    const outcome = await signInWithGoogleWithFallback({
      auth: fakeAuth,
      provider: fakeProvider,
      mode: 'signin',
      is18Plus: true,
      signInWithPopupFn: popupSpy,
      signInWithRedirectFn: redirectSpy,
      isMobile: false,
    });

    expect(outcome).toEqual({ credential: fakeCredential });
    expect(popupSpy).toHaveBeenCalledWith(fakeAuth, fakeProvider);
    expect(redirectSpy).not.toHaveBeenCalled();
    expect(consumePendingGoogleRedirectState()).toBeNull();
  });

  it('falls back to signInWithRedirect on auth/popup-blocked and saves pending redirect state', async () => {
    const fakeAuth = {} as Auth;
    const fakeProvider = {} as GoogleAuthProvider;

    const popupSpy = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('Popup blocked'), { code: 'auth/popup-blocked' }));
    const redirectSpy = vi.fn().mockResolvedValue(undefined);

    const outcome = await signInWithGoogleWithFallback({
      auth: fakeAuth,
      provider: fakeProvider,
      mode: 'signup',
      is18Plus: true,
      signInWithPopupFn: popupSpy,
      signInWithRedirectFn: redirectSpy,
      isMobile: false,
    });

    expect(outcome).toEqual({ redirected: true });
    expect(redirectSpy).toHaveBeenCalledWith(fakeAuth, fakeProvider);
    const saved = consumePendingGoogleRedirectState();
    expect(saved?.mode).toBe('signup');
    expect(saved?.is18Plus).toBe(true);
  });

  it('falls back to signInWithRedirect on mobile devices when popup fails', async () => {
    const fakeAuth = {} as Auth;
    const fakeProvider = {} as GoogleAuthProvider;

    const popupSpy = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('Popup closed'), { code: 'auth/popup-closed-by-user' }));
    const redirectSpy = vi.fn().mockResolvedValue(undefined);

    const outcome = await signInWithGoogleWithFallback({
      auth: fakeAuth,
      provider: fakeProvider,
      mode: 'signin',
      is18Plus: true,
      signInWithPopupFn: popupSpy,
      signInWithRedirectFn: redirectSpy,
      isMobile: true,
    });

    expect(outcome).toEqual({ redirected: true });
    expect(redirectSpy).toHaveBeenCalledWith(fakeAuth, fakeProvider);
    const saved = consumePendingGoogleRedirectState();
    expect(saved?.mode).toBe('signin');
  });

  it('rethrows desktop popup close error without triggering redirect', async () => {
    const fakeAuth = {} as Auth;
    const fakeProvider = {} as GoogleAuthProvider;
    const closeErr = Object.assign(new Error('User closed popup'), {
      code: 'auth/popup-closed-by-user',
    });

    const popupSpy = vi.fn().mockRejectedValue(closeErr);
    const redirectSpy = vi.fn().mockResolvedValue(undefined);

    await expect(
      signInWithGoogleWithFallback({
        auth: fakeAuth,
        provider: fakeProvider,
        mode: 'signin',
        is18Plus: true,
        signInWithPopupFn: popupSpy,
        signInWithRedirectFn: redirectSpy,
        isMobile: false,
      })
    ).rejects.toBe(closeErr);

    expect(redirectSpy).not.toHaveBeenCalled();
  });

  it('consumes synchronous popupPromise and triggers signInWithRedirect on auth/popup-blocked', async () => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    const fakeAuth = {} as Auth;
    const fakeProvider = {} as GoogleAuthProvider;
    const popupPromise = Promise.reject(
      Object.assign(new Error('Popup blocked'), { code: 'auth/popup-blocked' })
    );
    const redirectSpy = vi.fn().mockResolvedValue(undefined);

    const outcome = await consumePopupOrRedirectFallback({
      auth: fakeAuth,
      provider: fakeProvider,
      popupPromise,
      mode: 'signup',
      is18Plus: true,
      signInWithRedirectFn: redirectSpy,
      isMobile: false,
      target: 'customer',
    });

    expect(outcome).toEqual({ redirected: true });
    expect(redirectSpy).toHaveBeenCalledWith(fakeAuth, fakeProvider);

    sessionStorage.clear();
    const state = consumePendingGoogleRedirectState();
    expect(state?.mode).toBe('signup');
    expect(state?.is18Plus).toBe(true);
    expect(consumePendingGoogleRedirectState()).toBeNull();
  });
});
