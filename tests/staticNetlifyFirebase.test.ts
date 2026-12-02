import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Auth, GoogleAuthProvider, UserCredential } from 'firebase/auth';
import { safeFetchJson, parseJsonSafe } from '../src/lib/safeFetch';
import {
  DEFAULT_BUILT_IN_REELS,
  normalizeInstagramEmbedUrl,
  mergeInstagramReels,
  buildAdminCustomers,
  computeAdminStats,
} from '../src/lib/adminAnalytics';
import {
  isValidFirestoreImageUrl,
  MAX_FIRESTORE_IMAGE_URL_CHARS,
} from '../src/lib/imageCompression';
import {
  getRedirectResultOnce,
  resetRedirectResultCacheForTests,
  savePendingAdminGoogleRedirect,
  hasPendingAdminGoogleRedirect,
  consumePendingAdminGoogleRedirect,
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

describe('Static Netlify & Firebase Direct Mode Helpers', () => {
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', createMemoryStorage());
    resetRedirectResultCacheForTests();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('safeFetchJson', () => {
    it('returns { available: false, ok: false } without throwing when Netlify returns index.html on /api/*', async () => {
      const htmlFallback = new Response('<!DOCTYPE html><html><body>SPA</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(htmlFallback));

      const result = await safeFetchJson('/api/admin/login', { method: 'POST' });
      expect(result.available).toBe(false);
      expect(result.ok).toBe(false);
      expect(result.status).toBe(200);
      expect(result.data).toBeUndefined();
    });

    it('returns parsed data cleanly for application/json responses and surfaces API errors cleanly', async () => {
      const okJson = new Response(JSON.stringify({ ok: true, count: 3 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(okJson));

      const okRes = await safeFetchJson<{ ok: boolean; count: number }>('/api/catalog');
      expect(okRes).toEqual({
        ok: true,
        available: true,
        status: 200,
        data: { ok: true, count: 3 },
      });

      const errJson = new Response(JSON.stringify({ error: 'Invalid voucher code' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(errJson));

      const errRes = await safeFetchJson('/api/rewards/redeem', { method: 'POST' });
      expect(errRes.ok).toBe(false);
      expect(errRes.available).toBe(true);
      expect(errRes.status).toBe(400);
      expect(errRes.error).toBe('Invalid voucher code');
    });

    it('parseJsonSafe returns {} on empty, HTML, or invalid JSON responses and parses valid JSON', async () => {
      expect(await parseJsonSafe(new Response('', { status: 200 }))).toEqual({});
      expect(
        await parseJsonSafe(new Response('<!DOCTYPE html><html></html>', { status: 200 }))
      ).toEqual({});
      expect(await parseJsonSafe(new Response('{invalid-json', { status: 500 }))).toEqual({});
      expect(
        await parseJsonSafe(
          new Response(JSON.stringify({ user: { uid: 'u1' } }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        )
      ).toEqual({ user: { uid: 'u1' } });
    });
  });

  describe('Instagram Reels & Image Validation Helpers', () => {
    it('normalizes Instagram reel and post URLs to embed URLs', () => {
      expect(normalizeInstagramEmbedUrl('https://www.instagram.com/reel/Cxyz12345/?igsh=abc')).toBe(
        'https://www.instagram.com/reel/Cxyz12345/embed'
      );
      expect(normalizeInstagramEmbedUrl('https://instagram.com/p/Post_99/')).toBe(
        'https://www.instagram.com/p/Post_99/embed'
      );
      expect(normalizeInstagramEmbedUrl('https://example.com/not-ig')).toBeUndefined();
    });

    it('merges custom Firestore reels, built-in poster overrides, and hidden built-in reels', () => {
      const merged = mergeInstagramReels(
        [
          {
            id: 'ig_custom_1',
            reelUrl: 'https://www.instagram.com/reel/CustomReel1/',
            category: 'Chef Special',
            caption: 'Live Wok Flame',
            imageKey: 'momos',
            thumbnailUrl: 'data:image/webp;base64,AAA',
            createdAt: '2026-11-22T09:00:00.000Z',
          },
          {
            id: 'ig-reel-1',
            thumbnailUrl: 'https://cdn.example.com/poster1.webp',
          },
        ],
        ['ig-reel-2']
      );

      expect(merged.hiddenDefaultCount).toBe(1);
      expect(merged.allReels[0].id).toBe('ig_custom_1');
      expect(merged.allReels[0].embedUrl).toBe('https://www.instagram.com/reel/CustomReel1/embed');
      expect(merged.allReels.find((r) => r.id === 'ig-reel-1')?.thumbnailUrl).toBe(
        'https://cdn.example.com/poster1.webp'
      );
      expect(merged.allReels.some((r) => r.id === 'ig-reel-2')).toBe(false);
      expect(merged.allReels.length).toBe(DEFAULT_BUILT_IN_REELS.length);
    });

    it('validates image URLs and compressed data URLs strictly within Firestore size caps', () => {
      expect(isValidFirestoreImageUrl('')).toBe(true);
      expect(isValidFirestoreImageUrl('https://cdn.example.com/dish.webp')).toBe(true);
      expect(isValidFirestoreImageUrl('data:image/webp;base64,UklGRh4AAABXRUJQ')).toBe(true);
      expect(isValidFirestoreImageUrl('javascript:alert(1)')).toBe(false);
      expect(isValidFirestoreImageUrl('//protocol-relative.example.com/a.jpg')).toBe(false);
      expect(
        isValidFirestoreImageUrl(`data:image/jpeg;base64,${'A'.repeat(MAX_FIRESTORE_IMAGE_URL_CHARS)}`)
      ).toBe(false);
    });
  });

  describe('Admin Analytics & Customer Aggregation', () => {
    it('merges Firestore users, orders, and bookings cleanly and computes venue KPIs', () => {
      const users = [
        {
          uid: 'u1',
          name: 'Ayan Roy',
          email: 'ayan@example.com',
          phone: '+91 9876543210',
          authProvider: 'google' as const,
          is18Plus: true,
          spentPoints: 100,
          createdAt: '2026-11-20T10:00:00.000Z',
        },
      ];
      const orders = [
        {
          id: 'ORD1',
          userId: 'u1',
          customerName: 'Ayan Roy',
          phone: '+91 9876543210',
          address: 'Table 1',
          diningMode: 'dine-in' as const,
          itemsSummary: '1. Chicken Schezwan Momos x2 (Classic) - ₹240',
          subtotal: 240,
          status: 'Completed' as const,
          createdAt: '2026-11-21T14:00:00.000Z',
        },
        {
          id: 'ORD2',
          customerName: 'Walk In',
          phone: '+91 9000011111',
          address: 'Counter',
          diningMode: 'takeaway' as const,
          itemsSummary: '1. Classic Burger x1 (Classic) - ₹120',
          subtotal: 120,
          status: 'Cancelled' as const,
          createdAt: '2026-11-21T15:00:00.000Z',
        },
      ];
      const bookings = [
        {
          id: 'RES1',
          userId: 'u1',
          name: 'Ayan Roy',
          phone: '+91 9876543210',
          address: 'Bansberia',
          bookingType: 'pool',
          poolDuration: '30min',
          date: '2026-11-22',
          timeSlot: '6:00 PM',
          guests: 2,
          status: 'Confirmed' as const,
          createdAt: '2026-11-22T08:00:00.000Z',
        },
      ];

      const customers = buildAdminCustomers(users, orders, bookings);
      expect(customers).toHaveLength(2);
      const registered = customers.find((c) => c.id === 'u1')!;
      expect(registered.totalOrders).toBe(1);
      expect(registered.totalBookings).toBe(1);
      expect(registered.totalSpent).toBe(240);

      const stats = computeAdminStats(orders, bookings, customers, {
        pool15Price: 50,
        pool30Price: 90,
        ps5HourlyPrice: 150,
      });
      expect(stats.totalRevenue).toBe(240);
      expect(stats.estimatedGamingRevenue).toBe(90);
      expect(stats.combinedVenueRevenue).toBe(330);
      expect(stats.activeBookings).toBe(1);
      expect(stats.topItems[0]?.name).toBe('Chicken Schezwan Momos');
      expect(stats.topItems[0]?.count).toBe(2);
    });
  });

  describe('Admin Google Redirect Persistence & Single-Flight Redirect Result', () => {
    it('tracks target="admin" redirect state separately and resolves getRedirectResultOnce only once per Auth instance', async () => {
      const fakeAuth = {} as Auth;
      const fakeProvider = {} as GoogleAuthProvider;
      const popupSpy = vi
        .fn()
        .mockRejectedValue(Object.assign(new Error('Popup blocked'), { code: 'auth/popup-blocked' }));
      const redirectSpy = vi.fn().mockResolvedValue(undefined);

      const res = await signInWithGoogleWithFallback({
        auth: fakeAuth,
        provider: fakeProvider,
        mode: 'signin',
        is18Plus: true,
        signInWithPopupFn: popupSpy,
        signInWithRedirectFn: redirectSpy,
        isMobile: false,
        target: 'admin',
      });

      expect(res).toEqual({ redirected: true });
      expect(hasPendingAdminGoogleRedirect()).toBe(true);
      expect(consumePendingAdminGoogleRedirect()).toBe(true);
      expect(hasPendingAdminGoogleRedirect()).toBe(false);

      const cred = { user: { uid: 'user-1', email: 'test-admin@example.com' } } as UserCredential;
      const redirectResultFn = vi.fn().mockResolvedValue(cred);
      const [first, second] = await Promise.all([
        getRedirectResultOnce(fakeAuth, redirectResultFn),
        getRedirectResultOnce(fakeAuth, redirectResultFn),
      ]);
      expect(first).toBe(cred);
      expect(second).toBe(cred);
      expect(redirectResultFn).toHaveBeenCalledTimes(1);

      savePendingAdminGoogleRedirect();
      vi.useFakeTimers();
      vi.setSystemTime(Date.now() + 20 * 60 * 1000);
      expect(hasPendingAdminGoogleRedirect()).toBe(false);
    });

    it('recovers pending admin redirect from localStorage if mobile browser clears sessionStorage', async () => {
      const localStore = createMemoryStorage();
      vi.stubGlobal('localStorage', localStore);
      const fakeAuth = {} as Auth;
      const fakeProvider = {} as GoogleAuthProvider;
      const popupPromise = Promise.reject(
        Object.assign(new Error('Popup blocked'), { code: 'auth/popup-blocked' })
      );
      const redirectSpy = vi.fn().mockResolvedValue(undefined);

      const { consumePopupOrRedirectFallback } = await import('../src/lib/googleAuth');
      const res = await consumePopupOrRedirectFallback({
        auth: fakeAuth,
        provider: fakeProvider,
        popupPromise,
        mode: 'signin',
        is18Plus: true,
        signInWithRedirectFn: redirectSpy,
        isMobile: false,
        target: 'admin',
      });

      expect(res).toEqual({ redirected: true });
      expect(redirectSpy).toHaveBeenCalledWith(fakeAuth, fakeProvider);

      // Simulate sessionStorage wiped during cross-domain mobile OAuth redirect
      sessionStorage.clear();
      expect(hasPendingAdminGoogleRedirect()).toBe(true);
      expect(consumePendingAdminGoogleRedirect()).toBe(true);
      expect(hasPendingAdminGoogleRedirect()).toBe(false);
    });
  });

  describe('Database Admin Auth, Firestore Isolation Rules & AuditLogs Integrity', () => {
    it('enforces owner-only cross-user isolation, custom claims, and immutable AuditLogs in firestore.rules', async () => {
      const fs = await import('node:fs');
      const path = await import('node:path');
      const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

      expect(rules).toContain("request.auth.token.admin == true");
      expect(rules).toContain("request.auth.token.role == 'admin'");
      expect(rules).not.toContain('smdasif665@gmail.com');
      expect(rules).not.toContain('inovationai859@gmail.com');
      expect(rules).toContain('match /AuditLogs/{logId}');
      expect(rules).toContain('allow update, delete: if false;');
      expect(rules).toContain('match /diagnostic_activity/{probeId}');
      expect(rules).toContain("incoming().loyaltyPoints == 0");
      expect(rules).toContain("'address', 'is18Plus', 'dietaryPreference', 'createdAt', 'lastLoginAt'");
      expect(rules).toContain("incoming().userId == 'guest'");
      expect(rules).toContain("incoming().status == 'Pending'");
      expect(rules).toContain("match /orders/{orderId}");
      expect(rules).toContain(
        "allow get: if isValidId(orderId) && isSignedIn() && (existing().userId == request.auth.uid || isAdminUser());"
      );
      expect(rules).toContain("request.auth.token.email_verified == true");
    });

    it('removes AdminPortal UI from customer web app and keeps zero plaintext admin credentials in backend files', async () => {
      const fs = await import('node:fs');
      const path = await import('node:path');
      const adminPortalExists = fs.existsSync(
        path.resolve(process.cwd(), 'src/components/AdminPortal.tsx')
      );
      const adminDiagExists = fs.existsSync(
        path.resolve(process.cwd(), 'src/components/AdminDiagnostic.tsx')
      );
      const appSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/App.tsx'),
        'utf8'
      );
      const footerSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/components/Footer.tsx'),
        'utf8'
      );
      const serverSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'server.ts'),
        'utf8'
      );
      const netlifyApiSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'netlify/functions/api.ts'),
        'utf8'
      );
      const envExampleSrc = fs.readFileSync(
        path.resolve(process.cwd(), '.env.example'),
        'utf8'
      );

      expect(adminPortalExists).toBe(false);
      expect(adminDiagExists).toBe(false);
      expect(appSrc).not.toContain('AdminPortal');
      expect(appSrc).not.toContain('onOpenAdmin');
      expect(footerSrc).not.toContain('Admin Portal');
      expect(footerSrc).not.toContain('onOpenAdmin');

      const bannedUsername = ['Skmdasif', '786'].join('');
      const bannedPassword = ['hotspicy', '098765'].join('');
      const bannedLegacyEmail = ['smdasif665', '@gmail.com'].join('');

      for (const content of [appSrc, footerSrc, serverSrc, netlifyApiSrc, envExampleSrc]) {
        expect(content).not.toContain(bannedUsername);
        expect(content).not.toContain(bannedPassword);
        expect(content).not.toContain(bannedLegacyEmail);
      }
    });

    it('verifies netlify/functions/api.ts /api/admin/login accepts exact hashed username/password and rejects wrong credentials', async () => {
      const { default: handler } = await import('../netlify/functions/api');
      const validUsername = ['Skmdasif', '786'].join('');
      const validPassword = ['hotspicy', '098765'].join('');

      const badRes = await handler(
        new Request('https://example.com/.netlify/functions/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: validUsername.toLowerCase(), password: validPassword }),
        })
      );
      expect(badRes.status).toBe(401);

      const wrongPassRes = await handler(
        new Request('https://example.com/.netlify/functions/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: validUsername, password: 'wrong-password' }),
        })
      );
      expect(wrongPassRes.status).toBe(401);

      const okRes = await handler(
        new Request('https://example.com/.netlify/functions/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: validUsername, password: validPassword }),
        })
      );
      expect(okRes.status).toBe(200);
      const parsed = await okRes.json();
      expect(parsed.success).toBe(true);
      expect(parsed.token).toBeTruthy();

      const verifyRes = await handler(
        new Request('https://example.com/.netlify/functions/api/admin/verify', {
          method: 'GET',
          headers: { authorization: `Bearer ${parsed.token}` },
        })
      );
      expect(verifyRes.status).toBe(200);
    });

    it('renders full menu item names without ellipsis truncation, removes SpicyBot/Reels/PageLoader/Lenis/html2canvas, defers firebaseStore, and ships Netlify /api JSON routing', async () => {
      const fs = await import('node:fs');
      const path = await import('node:path');
      const bookMenuSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/components/BookMenu.tsx'),
        'utf8'
      );
      const appSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/App.tsx'),
        'utf8'
      );
      const catalogCtxSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/context/CatalogContext.tsx'),
        'utf8'
      );
      const authCtxSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/context/AuthContext.tsx'),
        'utf8'
      );
      const spicyBotExists = fs.existsSync(
        path.resolve(process.cwd(), 'src/components/SpicyBot.tsx')
      );
      const reelsExists = fs.existsSync(
        path.resolve(process.cwd(), 'src/components/InstagramCarousel.tsx')
      );
      const pageLoaderExists = fs.existsSync(
        path.resolve(process.cwd(), 'src/components/PageLoader.tsx')
      );
      const netlifyToml = fs.readFileSync(
        path.resolve(process.cwd(), 'netlify.toml'),
        'utf8'
      );
      const netlifyApi = fs.readFileSync(
        path.resolve(process.cwd(), 'netlify/functions/api.ts'),
        'utf8'
      );

      expect(bookMenuSrc).not.toContain('truncate');
      expect(bookMenuSrc).not.toContain('{item.description}');
      expect(bookMenuSrc).toContain('break-words');
      expect(spicyBotExists).toBe(false);
      expect(reelsExists).toBe(false);
      expect(pageLoaderExists).toBe(false);
      expect(appSrc).not.toContain('SpicyBot');
      expect(appSrc).not.toContain('InstagramCarousel');
      expect(appSrc).not.toContain('PageLoader');
      expect(appSrc).not.toContain('lenis');
      expect(catalogCtxSrc).not.toMatch(/from ['"]\.\.\/lib\/firebaseStore['"]/);
      expect(authCtxSrc).not.toMatch(/from ['"]\.\.\/lib\/firebaseStore['"]/);
      expect(netlifyToml).toContain('from = "/api/*"');
      expect(netlifyToml).toContain('to = "/.netlify/functions/api/:splat"');
      expect(netlifyApi).toContain('application/json');
    });
  });

  describe('19-Category Menu Catalog & Matched Cafe Dish Photos', () => {
    it('ships all 19 chapters, 117 items, and matched cafe WebP imagery for every dish', async () => {
      const { CATALOG_CHAPTERS, DEFAULT_CATALOG_ITEMS } = await import('../src/lib/venueCatalog');
      const { DISH_IMAGE_REGISTRY } = await import('../src/lib/dishImages');
      const { resolveCatalogDishPicture } = await import('../src/lib/catalogImages');

      expect(CATALOG_CHAPTERS).toHaveLength(19);
      expect(DEFAULT_CATALOG_ITEMS).toHaveLength(117);

      const usedAssets = new Set<string>();
      for (const item of DEFAULT_CATALOG_ITEMS) {
        expect(item.price).toBeGreaterThan(0);
        expect(item.description.trim().length).toBeGreaterThan(0);
        const reg = DISH_IMAGE_REGISTRY[item.id];
        expect(reg, `Missing DISH_IMAGE_REGISTRY entry for ${item.id}`).toBeDefined();
        const pic = resolveCatalogDishPicture(item);
        expect(pic?.src).toBe(reg.src);
        expect(reg.src).toBeTruthy();
        expect(reg.webpSrcSet).toContain('320w');
        expect(reg.webpSrcSet).toContain('640w');
        expect(reg.webpSrcSet).toContain('1080w');
        usedAssets.add(reg.src);
      }
      expect(usedAssets.size).toBeGreaterThanOrEqual(45);
    });
  });
});


