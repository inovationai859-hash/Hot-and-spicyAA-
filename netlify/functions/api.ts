import crypto from 'node:crypto';
import {
  CATALOG_CHAPTERS,
  DEFAULT_CATALOG_ITEMS,
  DEFAULT_GAMING_RATES,
  DEFAULT_VENUE_SETTINGS,
  formatOperatingHours,
  getIstMinutesOfDay,
  getOrderingCutoffLabel,
  isOrderingClosedAfterCutoff,
  parseTimeLabelToMinutes,
} from '../../src/lib/venueCatalog';
import { DEFAULT_BUILT_IN_REELS } from '../../src/lib/adminAnalytics';
import { normalizeOrderStatus } from '../../src/lib/orderNormalizer';

const DEFAULT_ADMIN_USERNAME_HASH =
  '3e24d3cf525561d97efbf8a4510dfd1c:e8fb59490902e989f5ef8d0a3cddc8a60d525ee63ccd5a67d8012c5c90ddd86990feea45c4b2c8bb18b5cb4de6da3ad339134c5bc3b6c8db339a62c989ed1f32';
const DEFAULT_ADMIN_PASSWORD_HASH =
  '45df5f8d58cd08900cd52f28c4be758f:db88e9f1c3a88fc4dc244089b34e0e50a12e53b2373f7f646f66554fd7be08eb0e6bbe8c85b064be487d9072a6cf0b295270c6d16494bfceeeaf3c6dd9d8306e';

const fallbackSecret = crypto.randomBytes(32).toString('hex');

function getAdminSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || fallbackSecret;
}

function hashScryptValue(value: string, salt?: string): string {
  const useSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(value, useSalt, 64).toString('hex');
  return `${useSalt}:${derived}`;
}

function resolveCredentialHash(envHash: string | undefined, envPlain: string | undefined, fallbackHash: string): string {
  if (envHash && envHash.includes(':')) return envHash.trim();
  if (envPlain && envPlain.trim()) return hashScryptValue(envPlain.trim());
  return fallbackHash;
}

function verifyScryptValue(value: string, storedHash: string): boolean {
  const [salt, hashHex] = storedHash.split(':');
  if (!salt || !hashHex) return false;
  const derivedHex = crypto.scryptSync(value, salt, 64).toString('hex');
  if (derivedHex.length !== hashHex.length) return false;
  return crypto.timingSafeEqual(Buffer.from(derivedHex, 'hex'), Buffer.from(hashHex, 'hex'));
}

function issueAdminToken(usernameHash: string): string {
  const payload = {
    role: 'admin',
    sub: 'admin-db',
    uhash: usernameHash.slice(0, 32),
    exp: Date.now() + 24 * 60 * 60 * 1000,
  };
  const str = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getAdminSecret()).update(str).digest('hex');
  return `${str}.${sig}`;
}

function verifyAdminToken(token: string | undefined, usernameHash: string): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [str, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getAdminSecret()).update(str).digest('hex');
  if (sig.length !== expectedSig.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return false;
  try {
    const payload = JSON.parse(Buffer.from(str, 'base64url').toString('utf8'));
    if (Date.now() > Number(payload.exp)) return false;
    if (payload.role !== 'admin' || payload.sub !== 'admin-db') return false;
    return payload.uhash === usernameHash.slice(0, 32);
  } catch {
    return false;
  }
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function parseRequestJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    const raw = await req.text();
    if (!raw.trim()) return {} as T;
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object' ? parsed : {}) as T;
  } catch {
    return {} as T;
  }
}

function normalizeApiPath(req: Request): string {
  const url = new URL(req.url);
  let path = url.pathname;
  if (path.startsWith('/.netlify/functions/api')) {
    path = '/api' + path.slice('/.netlify/functions/api'.length);
  }
  return path.replace(/\/+$/, '') || '/api';
}

export default async (req: Request): Promise<Response> => {
  try {
    const apiPath = normalizeApiPath(req);
    const method = req.method.toUpperCase();

    if (method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        },
      });
    }

    if (method === 'GET' && apiPath === '/api/health') {
      return jsonResponse({
        status: 'ok',
        service: 'hot-and-spicy-api',
        runtime: 'netlify-functions',
        timestamp: new Date().toISOString(),
      });
    }

    if (method === 'GET' && apiPath === '/api/catalog') {
      return jsonResponse({
        items: DEFAULT_CATALOG_ITEMS,
        chapters: CATALOG_CHAPTERS,
        gamingRates: DEFAULT_GAMING_RATES,
        venueSettings: DEFAULT_VENUE_SETTINGS,
      });
    }

    if (method === 'GET' && apiPath === '/api/gaming-status') {
      const istMinutes = getIstMinutesOfDay();
      const openMin = parseTimeLabelToMinutes(DEFAULT_VENUE_SETTINGS.openingTime, 13 * 60 + 30);
      const closeMin = parseTimeLabelToMinutes(DEFAULT_VENUE_SETTINGS.closingTime, 22 * 60);
      const isOrderingClosed = isOrderingClosedAfterCutoff(DEFAULT_VENUE_SETTINGS);
      const isOpenHours = !isOrderingClosed && istMinutes >= openMin && istMinutes < closeMin;
      const cutoffLabel = getOrderingCutoffLabel(DEFAULT_VENUE_SETTINGS);

      return jsonResponse({
        isOpenHours,
        isOrderingClosed,
        kitchenLastOrder: cutoffLabel,
        operatingHours: formatOperatingHours(DEFAULT_VENUE_SETTINGS),
        pool: {
          total: 2,
          occupied: 0,
          available: 2,
          status: isOrderingClosed ? `Closed After ${cutoffLabel}` : 'Available Now',
        },
        ps5: {
          total: 3,
          occupied: 0,
          available: 3,
          status: isOrderingClosed ? `Closed After ${cutoffLabel}` : 'Available Now',
        },
        rates: DEFAULT_GAMING_RATES,
        updatedAt: new Date().toISOString(),
      });
    }

    if (method === 'GET' && apiPath === '/api/maps-config') {
      const apiKey = (
        process.env.VITE_GOOGLE_MAPS_API_KEY ||
        process.env.GOOGLE_MAPS_API_KEY ||
        ''
      ).trim();
      return jsonResponse({ apiKey });
    }

    if (method === 'GET' && apiPath === '/api/instagram-feed') {
      return jsonResponse({
        reels: DEFAULT_BUILT_IN_REELS,
        source: 'curated',
      });
    }

    if (method === 'POST' && apiPath === '/api/orders') {
      if (isOrderingClosedAfterCutoff(DEFAULT_VENUE_SETTINGS)) {
        const cutoffLabel = getOrderingCutoffLabel(DEFAULT_VENUE_SETTINGS);
        return jsonResponse(
          {
            error: `Restaurant orders and 8-Ball Pool bookings are closed after ${cutoffLabel} IST.`,
            closed: true,
            kitchenLastOrder: cutoffLabel,
          },
          403
        );
      }

      const body = await parseRequestJson<{
        customerName?: string;
        phone?: string;
        address?: string;
        diningMode?: string;
        itemsSummary?: string;
        subtotal?: number;
        is18Confirmed?: boolean;
      }>(req);

      const customerName = String(body.customerName || '').trim();
      const phone = String(body.phone || '').trim();
      const rawAddress = String(body.address || '').trim();
      const resolvedDiningMode =
        body.diningMode === 'delivery'
          ? 'delivery'
          : body.diningMode === 'takeaway'
          ? 'takeaway'
          : 'dine-in';
      const address = rawAddress || (resolvedDiningMode === 'takeaway' ? 'Takeaway Counter' : '');
      const subtotal = Number(body.subtotal ?? 0);

      if (!customerName || !phone || !address) {
        return jsonResponse(
          {
            error:
              resolvedDiningMode === 'delivery'
                ? 'Customer name, phone number, and delivery address are required.'
                : 'Customer name, phone number, and table details are required.',
          },
          400
        );
      }
      if (!Number.isFinite(subtotal) || subtotal <= 0) {
        return jsonResponse({ error: 'Order subtotal must be greater than zero.' }, 400);
      }

      const orderId = `HS${Date.now().toString(36).toUpperCase()}${Math.random()
        .toString(36)
        .slice(2, 5)
        .toUpperCase()}`;
      const createdAt = new Date().toISOString();

      return jsonResponse(
        {
          ok: true,
          orderId,
          details: {
            id: orderId,
            customerName,
            phone,
            address,
            diningMode: resolvedDiningMode,
            itemsSummary: String(body.itemsSummary || ''),
            subtotal,
            status: normalizeOrderStatus('Pending'),
            is18Confirmed: Boolean(body.is18Confirmed ?? true),
            createdAt,
          },
        },
        201
      );
    }

    if (method === 'POST' && apiPath === '/api/reservations') {
      if (isOrderingClosedAfterCutoff(DEFAULT_VENUE_SETTINGS)) {
        const cutoffLabel = getOrderingCutoffLabel(DEFAULT_VENUE_SETTINGS);
        return jsonResponse(
          {
            error: `Restaurant orders and 8-Ball Pool bookings are closed after ${cutoffLabel} IST.`,
            closed: true,
            kitchenLastOrder: cutoffLabel,
          },
          403
        );
      }

      const body = await parseRequestJson<{
        name?: string;
        phone?: string;
        bookingType?: string;
        date?: string;
        timeSlot?: string;
      }>(req);

      const name = String(body.name || '').trim();
      const phone = String(body.phone || '').trim();
      if (!name || !phone) {
        return jsonResponse({ error: 'Guest name and phone number are required.' }, 400);
      }

      const reservationId = `RES${Date.now().toString(36).toUpperCase()}${Math.random()
        .toString(36)
        .slice(2, 5)
        .toUpperCase()}`;

      return jsonResponse(
        {
          ok: true,
          reservationId,
          details: {
            id: reservationId,
            name,
            phone,
            bookingType: String(body.bookingType || 'dining'),
            date: String(body.date || ''),
            timeSlot: String(body.timeSlot || ''),
            status: 'Confirmed',
            createdAt: new Date().toISOString(),
          },
        },
        201
      );
    }

    const hasExplicitUsernameOverride = Boolean(
      process.env.ADMIN_USERNAME_HASH?.trim() || process.env.ADMIN_USERNAME?.trim()
    );
    const adminUserHash = resolveCredentialHash(
      process.env.ADMIN_USERNAME_HASH,
      process.env.ADMIN_USERNAME,
      DEFAULT_ADMIN_USERNAME_HASH
    );
    const adminPassHash = resolveCredentialHash(
      process.env.ADMIN_PASSWORD_HASH,
      hasExplicitUsernameOverride ? process.env.ADMIN_PASSWORD : undefined,
      DEFAULT_ADMIN_PASSWORD_HASH
    );

    if (method === 'POST' && apiPath === '/api/admin/login') {
      const body = await parseRequestJson<{ username?: unknown; password?: unknown }>(req);
      const rawUsername = typeof body.username === 'string' ? body.username.trim() : '';
      const rawPassword = typeof body.password === 'string' ? body.password : '';
      if (!rawUsername || !rawPassword) {
        return jsonResponse(
          { error: 'Both administrator username and password are required.' },
          400
        );
      }
      const userMatch = verifyScryptValue(rawUsername, adminUserHash);
      const passMatch = verifyScryptValue(rawPassword, adminPassHash);
      if (!userMatch || !passMatch) {
        return jsonResponse(
          { error: 'Invalid administrator username or password.' },
          401
        );
      }
      const token = issueAdminToken(adminUserHash);
      return jsonResponse({
        success: true,
        token,
        admin: { name: 'Hot & Spicy Administrator', role: 'admin' },
      });
    }

    if (method === 'GET' && apiPath === '/api/admin/verify') {
      const authHeader = req.headers.get('authorization') || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
      if (!verifyAdminToken(token, adminUserHash)) {
        return jsonResponse({ valid: false }, 401);
      }
      return jsonResponse({ valid: true });
    }

    return jsonResponse({ error: `API endpoint ${apiPath} not found.` }, 404);
  } catch (err) {
    return jsonResponse(
      {
        error: err instanceof Error ? err.message : 'Unexpected server error.',
      },
      500
    );
  }
};
