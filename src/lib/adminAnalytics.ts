import type { GamingRates } from './venueCatalog.ts';
import type { VenueImageKey } from './imageTransform.ts';
import { getIstDateString } from './orderNormalizer.ts';
import { calculateLoyaltyFromOrders, getLoyaltyTier } from './loyalty.ts';

export interface FirestoreUserRecord {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  phoneVerified?: boolean;
  authProvider?: 'email' | 'phone' | 'google';
  address?: string;
  is18Plus?: boolean;
  dietaryPreference?: 'all' | 'veg' | 'non-veg';
  loyaltyPoints?: number;
  earnedPoints?: number;
  spentPoints?: number;
  loyaltyTier?: string;
  createdAt?: string;
  lastLoginAt?: string;
}

export interface AdminOrderRecord {
  id: string;
  userId?: string;
  customerEmail?: string;
  customerName: string;
  phone: string;
  address: string;
  diningMode: 'dine-in' | 'takeaway' | 'delivery';
  itemsSummary: string;
  subtotal: number;
  status: 'Pending' | 'Preparing' | 'Ready' | 'Completed' | 'Cancelled';
  createdAt: string;
}

export interface AdminReservationRecord {
  id: string;
  userId?: string;
  name: string;
  phone: string;
  address: string;
  bookingType: string;
  poolDuration?: string;
  date: string;
  timeSlot: string;
  guests: number;
  status: 'Confirmed' | 'Completed' | 'Cancelled';
  createdAt: string;
}

export interface AdminCustomerRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  is18Plus: boolean;
  authProvider: 'email' | 'phone' | 'google' | 'guest';
  loyaltyTier?: string;
  loyaltyPoints?: number;
  earnedPoints?: number;
  spentPoints?: number;
  createdAt: string;
  lastActivityAt: string;
  orders: AdminOrderRecord[];
  bookings: AdminReservationRecord[];
  totalOrders: number;
  completedOrders: number;
  totalBookings: number;
  totalSpent: number;
}

export interface AdminStatsSummary {
  totalRevenue: number;
  completedRevenue: number;
  pendingRevenue: number;
  todayRevenue: number;
  avgOrderValue: number;
  estimatedGamingRevenue: number;
  combinedVenueRevenue: number;
  totalOrders: number;
  pendingOrdersCount: number;
  preparingOrdersCount: number;
  completedOrdersCount: number;
  cancelledOrdersCount: number;
  dineInCount: number;
  takeawayCount: number;
  deliveryCount: number;
  activeBookings: number;
  totalBookings: number;
  totalCustomers: number;
  dailyRevenue: Array<{ date: string; label: string; revenue: number; ordersCount: number }>;
  topItems: Array<{ name: string; count: number; revenue: number }>;
}

export interface InstagramReelRecord {
  id: string;
  reelUrl?: string;
  permalink: string;
  category: string;
  caption: string;
  imageKey: VenueImageKey;
  thumbnailUrl?: string;
  mediaUrl?: string;
  embedUrl?: string;
  mediaType?: 'IMAGE' | 'VIDEO' | 'REEL';
  duration?: string;
  views?: number;
  likes: number;
  comments: number;
  isCustom?: boolean;
  timestamp: string;
  createdAt?: string;
}

const BUILTIN_BASE_TS = new Date('2026-11-20T12:00:00.000Z').getTime();

export const DEFAULT_BUILT_IN_REELS: InstagramReelRecord[] = [
  {
    id: 'ig-reel-1',
    imageKey: 'tandoor',
    mediaType: 'REEL',
    duration: '0:24',
    views: 2480,
    caption:
      'Live charcoal tandoor flame reel — smoky Chicken & Paneer Tikka skewers sizzling straight off the embers.',
    permalink: 'https://www.instagram.com/hotandspicy_aa/reels/',
    timestamp: new Date(BUILTIN_BASE_TS - 8 * 60 * 60 * 1000).toISOString(),
    likes: 612,
    comments: 47,
    category: 'Tandoor Flame Reel',
    isCustom: false,
  },
  {
    id: 'ig-reel-2',
    imageKey: 'pool',
    mediaType: 'REEL',
    duration: '0:19',
    views: 1920,
    caption:
      'Clean 8-Ball break shot at our Boropara More championship pool lounge — rack em up tonight after 6 PM.',
    permalink: 'https://www.instagram.com/hotandspicy_aa/reels/',
    timestamp: new Date(BUILTIN_BASE_TS - 28 * 60 * 60 * 1000).toISOString(),
    likes: 504,
    comments: 38,
    category: '8-Ball Break Reel',
    isCustom: false,
  },
  {
    id: 'ig-reel-3',
    imageKey: 'momos',
    mediaType: 'REEL',
    duration: '0:21',
    views: 2150,
    caption:
      'High-flame wok toss: fiery Schezwan Pan-Tossed Momos glazed with roasted garlic and spring onions.',
    permalink: 'https://www.instagram.com/hotandspicy_aa/reels/',
    timestamp: new Date(BUILTIN_BASE_TS - 3 * 24 * 60 * 60 * 1000).toISOString(),
    likes: 579,
    comments: 44,
    category: 'Wok Toss Reel',
    isCustom: false,
  },
  {
    id: 'ig-reel-4',
    imageKey: 'ps5',
    mediaType: 'REEL',
    duration: '0:28',
    views: 2690,
    caption:
      'Last-minute EA Sports FC 25 & Tekken 8 tournament highlights from our 4K 120Hz PS5 gaming booths.',
    permalink: 'https://www.instagram.com/hotandspicy_aa/reels/',
    timestamp: new Date(BUILTIN_BASE_TS - 5 * 24 * 60 * 60 * 1000).toISOString(),
    likes: 645,
    comments: 53,
    category: 'PS5 Arena Reel',
    isCustom: false,
  },
  {
    id: 'ig-reel-5',
    imageKey: 'frappe',
    mediaType: 'REEL',
    duration: '0:16',
    views: 1580,
    caption:
      'Slow-motion iced hazelnut mocha frappe swirl topped with velvety whipped cream & dark cocoa dust.',
    permalink: 'https://www.instagram.com/hotandspicy_aa/reels/',
    timestamp: new Date(BUILTIN_BASE_TS - 7 * 24 * 60 * 60 * 1000).toISOString(),
    likes: 438,
    comments: 27,
    category: 'Café Pour Reel',
    isCustom: false,
  },
  {
    id: 'ig-1',
    imageKey: 'combos',
    mediaType: 'IMAGE',
    caption:
      'Weekend lounge spread at Boropara More — spicy platters, grilled kebabs, and chilled coolers.',
    permalink: 'https://instagram.com/hotandspicy_aa',
    timestamp: new Date(BUILTIN_BASE_TS - 2 * 24 * 60 * 60 * 1000).toISOString(),
    likes: 532,
    comments: 41,
    category: 'Signature Combos',
    isCustom: false,
  },
  {
    id: 'ig-2',
    imageKey: 'pizza',
    mediaType: 'IMAGE',
    caption:
      'Hand-stretched wood-fired crust loaded with blistered veggies, fresh basil, and melted mozzarella.',
    permalink: 'https://instagram.com/hotandspicy_aa',
    timestamp: new Date(BUILTIN_BASE_TS - 9 * 24 * 60 * 60 * 1000).toISOString(),
    likes: 394,
    comments: 19,
    category: 'Artisan Pizza',
    isCustom: false,
  },
];

export function normalizeInstagramEmbedUrl(rawUrl: string): string | undefined {
  try {
    const u = new URL(rawUrl);
    if (!u.hostname.toLowerCase().includes('instagram.com')) return undefined;
    const match = u.pathname.match(/\/(reel|p|tv)\/([A-Za-z0-9_-]+)/i);
    if (!match) return undefined;
    const kind = match[1].toLowerCase() === 'p' ? 'p' : 'reel';
    return `https://www.instagram.com/${kind}/${match[2]}/embed`;
  } catch {
    return undefined;
  }
}

export function mergeInstagramReels(
  firestoreReels: Partial<InstagramReelRecord>[],
  hiddenDefaultIds: string[] = []
): {
  visibleReels: InstagramReelRecord[];
  allReels: InstagramReelRecord[];
  hiddenDefaultCount: number;
} {
  const hiddenSet = new Set(hiddenDefaultIds);
  const docMap = new Map<string, Partial<InstagramReelRecord>>();
  for (const item of firestoreReels) {
    if (item && typeof item.id === 'string' && item.id) {
      docMap.set(item.id, item);
    }
  }

  const customReels: InstagramReelRecord[] = [];
  for (const item of firestoreReels) {
    const isBuiltInId = DEFAULT_BUILT_IN_REELS.some((d) => d.id === item.id);
    if (!isBuiltInId && item.id) {
      const permalink = item.reelUrl || item.permalink || 'https://www.instagram.com/hotandspicy_aa/reels/';
      customReels.push({
        id: item.id,
        reelUrl: item.reelUrl || permalink,
        permalink,
        embedUrl: item.embedUrl || normalizeInstagramEmbedUrl(permalink),
        category: item.category || 'Featured Reel',
        caption: item.caption || '',
        imageKey: (item.imageKey || 'tandoor') as VenueImageKey,
        thumbnailUrl: item.thumbnailUrl || undefined,
        mediaUrl: item.mediaUrl || undefined,
        mediaType: item.mediaType || 'REEL',
        duration: item.duration || '0:25',
        views: typeof item.views === 'number' ? item.views : 1200,
        likes: typeof item.likes === 'number' ? item.likes : 310,
        comments: typeof item.comments === 'number' ? item.comments : 24,
        isCustom: true,
        timestamp: item.timestamp || item.createdAt || new Date().toISOString(),
        createdAt: item.createdAt || item.timestamp,
      });
    }
  }

  customReels.sort(
    (a, b) => new Date(b.createdAt || b.timestamp).getTime() - new Date(a.createdAt || a.timestamp).getTime()
  );

  let hiddenDefaultCount = 0;
  const visibleDefaults: InstagramReelRecord[] = [];
  for (const builtIn of DEFAULT_BUILT_IN_REELS) {
    if (hiddenSet.has(builtIn.id)) {
      hiddenDefaultCount += 1;
      continue;
    }
    const override = docMap.get(builtIn.id);
    visibleDefaults.push({
      ...builtIn,
      thumbnailUrl: override?.thumbnailUrl || builtIn.thumbnailUrl,
    });
  }

  const allReels = [...customReels, ...visibleDefaults];
  return {
    visibleReels: allReels,
    allReels,
    hiddenDefaultCount,
  };
}

export function buildAdminCustomers(
  users: FirestoreUserRecord[],
  orders: AdminOrderRecord[],
  bookings: AdminReservationRecord[]
): AdminCustomerRecord[] {
  const custMap = new Map<string, AdminCustomerRecord>();

  for (const u of users) {
    const earned = Number(u.earnedPoints) || 0;
    const spent = Number(u.spentPoints) || 0;
    const available =
      typeof u.loyaltyPoints === 'number'
        ? u.loyaltyPoints
        : Math.max(0, earned - spent);

    custMap.set(u.uid, {
      id: u.uid,
      name: u.name || 'Hot & Spicy Guest',
      email: u.email || '',
      phone: u.phone || '',
      address: u.address || '',
      is18Plus: Boolean(u.is18Plus),
      authProvider: u.authProvider || 'email',
      loyaltyTier: u.loyaltyTier || getLoyaltyTier(earned).name,
      loyaltyPoints: available,
      earnedPoints: earned,
      spentPoints: spent,
      createdAt: u.createdAt || '',
      lastActivityAt: u.lastLoginAt || u.createdAt || '',
      orders: [],
      bookings: [],
      totalOrders: 0,
      completedOrders: 0,
      totalBookings: 0,
      totalSpent: 0,
    });
  }

  const findCustomerKey = (userId?: string, phone?: string, email?: string) => {
    if (userId && userId !== 'walkin' && custMap.has(userId)) return userId;
    const cleanEmail = (email || '').trim().toLowerCase();
    if (cleanEmail) {
      for (const [k, c] of custMap.entries()) {
        if (c.email.trim().toLowerCase() === cleanEmail) return k;
      }
    }
    const digits = (phone || '').replace(/\D/g, '').slice(-10);
    if (digits.length >= 10) {
      for (const [k, c] of custMap.entries()) {
        if (c.phone.replace(/\D/g, '').slice(-10) === digits) return k;
      }
    }
    return null;
  };

  for (const o of orders) {
    let key = findCustomerKey(o.userId, o.phone, o.customerEmail);
    if (!key) {
      const digits = (o.phone || '').replace(/\D/g, '').slice(-10);
      key = digits ? `guest-${digits}` : `guest-${o.customerName.toLowerCase().replace(/\s+/g, '-')}`;
      if (!custMap.has(key)) {
        custMap.set(key, {
          id: key,
          name: o.customerName,
          email: o.customerEmail || '',
          phone: o.phone || '',
          address: o.address || '',
          is18Plus: true,
          authProvider: 'guest',
          loyaltyTier: 'Guest Counter',
          loyaltyPoints: 0,
          earnedPoints: 0,
          spentPoints: 0,
          createdAt: o.createdAt,
          lastActivityAt: o.createdAt,
          orders: [],
          bookings: [],
          totalOrders: 0,
          completedOrders: 0,
          totalBookings: 0,
          totalSpent: 0,
        });
      }
    }
    const rec = custMap.get(key)!;
    rec.orders.push(o);
    rec.totalOrders += 1;
    if (o.status !== 'Cancelled') {
      rec.totalSpent += Number(o.subtotal) || 0;
    }
    if (o.status === 'Completed') {
      rec.completedOrders += 1;
    }
    if (!rec.phone && o.phone) rec.phone = o.phone;
    if (!rec.address && o.address && o.address !== 'Lounge Table' && o.address !== 'Lounge Seat' && o.address !== 'Takeaway Counter') {
      rec.address = o.address;
    }
    if (new Date(o.createdAt) > new Date(rec.lastActivityAt || 0)) {
      rec.lastActivityAt = o.createdAt;
    }
  }

  for (const b of bookings) {
    let key = findCustomerKey(b.userId, b.phone);
    if (!key) {
      const digits = (b.phone || '').replace(/\D/g, '').slice(-10);
      key = digits ? `guest-${digits}` : `guest-${b.name.toLowerCase().replace(/\s+/g, '-')}`;
      if (!custMap.has(key)) {
        custMap.set(key, {
          id: key,
          name: b.name,
          email: '',
          phone: b.phone || '',
          address: b.address || '',
          is18Plus: true,
          authProvider: 'guest',
          loyaltyTier: 'Guest Counter',
          loyaltyPoints: 0,
          earnedPoints: 0,
          spentPoints: 0,
          createdAt: b.createdAt,
          lastActivityAt: b.createdAt,
          orders: [],
          bookings: [],
          totalOrders: 0,
          completedOrders: 0,
          totalBookings: 0,
          totalSpent: 0,
        });
      }
    }
    const rec = custMap.get(key)!;
    rec.bookings.push(b);
    rec.totalBookings += 1;
    if (!rec.phone && b.phone) rec.phone = b.phone;
    if (!rec.address && b.address) rec.address = b.address;
    if (new Date(b.createdAt) > new Date(rec.lastActivityAt || 0)) {
      rec.lastActivityAt = b.createdAt;
    }
  }

  // Recompute loyalty summary for registered users based on merged order history
  for (const rec of custMap.values()) {
    if (rec.authProvider !== 'guest') {
      const calc = calculateLoyaltyFromOrders(rec.orders);
      rec.earnedPoints = Math.max(rec.earnedPoints || 0, calc.earnedPoints);
      const spent = rec.spentPoints || 0;
      rec.loyaltyPoints = Math.max(0, rec.earnedPoints - spent);
      rec.loyaltyTier = getLoyaltyTier(rec.earnedPoints).name;
    }
  }

  return Array.from(custMap.values()).sort(
    (a, b) => new Date(b.lastActivityAt || 0).getTime() - new Date(a.lastActivityAt || 0).getTime()
  );
}

export function computeAdminStats(
  orders: AdminOrderRecord[],
  reservations: AdminReservationRecord[],
  customers: AdminCustomerRecord[],
  gamingRates: GamingRates
): AdminStatsSummary {
  const nonCancelledOrders = orders.filter((o) => o.status !== 'Cancelled');
  const completedOrders = orders.filter((o) => o.status === 'Completed');
  const pendingOrPrepOrders = orders.filter(
    (o) => o.status === 'Pending' || o.status === 'Preparing' || o.status === 'Ready'
  );

  const totalRevenue = nonCancelledOrders.reduce((sum, o) => sum + (Number(o.subtotal) || 0), 0);
  const completedRevenue = completedOrders.reduce((sum, o) => sum + (Number(o.subtotal) || 0), 0);
  const pendingRevenue = pendingOrPrepOrders.reduce((sum, o) => sum + (Number(o.subtotal) || 0), 0);

  const todayStr = getIstDateString();
  const todayRevenue = nonCancelledOrders
    .filter((o) => o.createdAt && getIstDateString(new Date(o.createdAt)) === todayStr)
    .reduce((sum, o) => sum + (Number(o.subtotal) || 0), 0);

  const estimatedGamingRevenue = reservations.reduce((sum, r) => {
    if (r.status === 'Cancelled') return sum;
    if (r.bookingType === 'ps5') return sum + gamingRates.ps5HourlyPrice;
    if (r.bookingType === 'pool') {
      return (
        sum +
        (r.poolDuration === '30min' ? gamingRates.pool30Price : gamingRates.pool15Price)
      );
    }
    return sum;
  }, 0);

  const dailyMap = new Map<string, { date: string; label: string; revenue: number; ordersCount: number }>();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    const key = getIstDateString(d);
    const label = d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      timeZone: 'Asia/Kolkata',
    });
    dailyMap.set(key, { date: key, label, revenue: 0, ordersCount: 0 });
  }

  for (const o of nonCancelledOrders) {
    const key = o.createdAt ? getIstDateString(new Date(o.createdAt)) : '';
    const slot = dailyMap.get(key);
    if (slot) {
      slot.revenue += Number(o.subtotal) || 0;
      slot.ordersCount += 1;
    }
  }

  const itemTotals = new Map<string, { name: string; count: number; revenue: number }>();
  for (const o of nonCancelledOrders) {
    const lines = String(o.itemsSummary || '').split('\n');
    for (const line of lines) {
      const m = line.match(/(?:\d+\.\s*)?([^x(\n]+?)\s+x(\d+).*?₹\s*([\d,]+)/i);
      if (m) {
        const name = m[1].trim();
        const count = Number(m[2]) || 1;
        const rev = Number(m[3].replace(/,/g, '')) || 0;
        const curr = itemTotals.get(name) || { name, count: 0, revenue: 0 };
        curr.count += count;
        curr.revenue += rev;
        itemTotals.set(name, curr);
      }
    }
  }

  const topItems = Array.from(itemTotals.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  return {
    totalRevenue,
    completedRevenue,
    pendingRevenue,
    todayRevenue,
    avgOrderValue: nonCancelledOrders.length
      ? Math.round(totalRevenue / nonCancelledOrders.length)
      : 0,
    estimatedGamingRevenue,
    combinedVenueRevenue: totalRevenue + estimatedGamingRevenue,
    totalOrders: orders.length,
    pendingOrdersCount: orders.filter((o) => o.status === 'Pending').length,
    preparingOrdersCount: orders.filter((o) => o.status === 'Preparing' || o.status === 'Ready').length,
    completedOrdersCount: completedOrders.length,
    cancelledOrdersCount: orders.filter((o) => o.status === 'Cancelled').length,
    dineInCount: nonCancelledOrders.filter((o) => o.diningMode === 'dine-in').length,
    takeawayCount: nonCancelledOrders.filter((o) => o.diningMode === 'takeaway').length,
    deliveryCount: nonCancelledOrders.filter((o) => o.diningMode === 'delivery').length,
    activeBookings: reservations.filter((r) => r.status === 'Confirmed').length,
    totalBookings: reservations.length,
    totalCustomers: customers.length,
    dailyRevenue: Array.from(dailyMap.values()),
    topItems,
  };
}
