import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  OperationType,
  handleFirestoreError,
  type User,
} from '../firebase';
import {
  CATALOG_CHAPTERS,
  DEFAULT_CATALOG_ITEMS,
  DEFAULT_GAMING_RATES,
  DEFAULT_VENUE_SETTINGS,
  getOrderingCutoffLabel,
  isOrderingClosedAfterCutoff,
  normalizeVenueAddress,
  type CatalogImageKey,
  type CatalogItem,
  type GamingRates,
  type VenueSettings,
} from './venueCatalog';
import { normalizeDiningMode, resolveNonNegativeRate } from './orderNormalizer';
import { calculateLoyaltyFromOrders, LOYALTY_REWARDS_CATALOG } from './loyalty';
import {
  MAX_FIRESTORE_IMAGE_URL_CHARS,
  isValidFirestoreImageUrl,
} from './imageCompression';
import {
  DEFAULT_BUILT_IN_REELS,
  buildAdminCustomers,
  computeAdminStats,
  mergeInstagramReels,
  normalizeInstagramEmbedUrl,
  type AdminCustomerRecord,
  type AdminOrderRecord,
  type AdminReservationRecord,
  type AdminStatsSummary,
  type FirestoreUserRecord,
  type InstagramReelRecord,
} from './adminAnalytics';
import type { VenueImageKey } from './imageTransform';
import type {
  DietaryPreference,
  LoyaltyRewardVoucher,
  LoyaltySummary,
  ReservationRequest,
  UserOrderRecord,
  UserProfile,
} from '../types';

const VALID_FIRESTORE_ID = /^[a-zA-Z0-9_-]+$/;
const VALID_CATALOG_IMAGE_KEYS = new Set<CatalogImageKey>([
  'momos',
  'tandoor',
  'pizza',
  'burger',
  'noodles',
  'frappe',
]);
const VALID_REEL_IMAGE_KEYS = new Set<VenueImageKey>([
  'momos',
  'tandoor',
  'pizza',
  'burger',
  'noodles',
  'frappe',
  'pool',
  'ps5',
  'store',
  'combos',
]);

function isPermissionError(error: unknown): boolean {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return code === 'permission-denied' || msg.includes('permission') || msg.includes('insufficient');
}

export async function checkAdminDocumentInFirestore(uid: string): Promise<boolean> {
  if (!uid || !VALID_FIRESTORE_ID.test(uid)) {
    return false;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export interface UserProfileAdminFieldStatus {
  exists: boolean;
  adminFlag: boolean;
  role: string | null;
  error?: string;
}

export async function checkUserAdminFieldInFirestore(
  uid: string
): Promise<UserProfileAdminFieldStatus> {
  if (!uid || !VALID_FIRESTORE_ID.test(uid)) {
    return { exists: false, adminFlag: false, role: null };
  }
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      return { exists: false, adminFlag: false, role: null };
    }
    const data = snap.data() as Record<string, unknown>;
    return {
      exists: true,
      adminFlag: data.admin === true,
      role: typeof data.role === 'string' ? data.role : null,
    };
  } catch (err) {
    return {
      exists: false,
      adminFlag: false,
      role: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export interface AdminAccessVerificationResult {
  isAdmin: boolean;
  hasAdminClaim: boolean;
  hasAdminDoc: boolean;
  hasUserAdminFlag: boolean;
  userProfileStatus: UserProfileAdminFieldStatus;
  claims: Record<string, unknown>;
  matchesAdminEmail: boolean;
  emailVerified: boolean;
  needsEmailVerification: boolean;
}

export async function verifyAdminAccessInFirestore(
  user: User | null | undefined,
  forceRefreshClaims = false
): Promise<AdminAccessVerificationResult> {
  if (!user) {
    return {
      isAdmin: false,
      hasAdminClaim: false,
      hasAdminDoc: false,
      hasUserAdminFlag: false,
      userProfileStatus: { exists: false, adminFlag: false, role: null },
      claims: {},
      matchesAdminEmail: false,
      emailVerified: false,
      needsEmailVerification: false,
    };
  }

  let claims: Record<string, unknown> = {};
  try {
    const tokenResult = await user.getIdTokenResult(forceRefreshClaims);
    claims = (tokenResult.claims || {}) as Record<string, unknown>;
  } catch {
    claims = {};
  }

  const hasAdminClaim = claims.admin === true || claims.role === 'admin';
  const emailVerified = Boolean(user.emailVerified || claims.email_verified === true);

  const [hasAdminDoc, userProfileStatus] = await Promise.all([
    checkAdminDocumentInFirestore(user.uid),
    checkUserAdminFieldInFirestore(user.uid),
  ]);

  const hasUserAdminFlag = userProfileStatus.adminFlag;
  const isAdmin =
    hasAdminClaim ||
    (emailVerified && (hasAdminDoc || hasUserAdminFlag));
  const matchesAdminEmail = isAdmin;
  const needsEmailVerification = !emailVerified;

  return {
    isAdmin,
    hasAdminClaim,
    hasAdminDoc,
    hasUserAdminFlag,
    userProfileStatus,
    claims,
    matchesAdminEmail,
    emailVerified,
    needsEmailVerification,
  };
}

export interface AuditLogRecord {
  id: string;
  action: string;
  targetCollection: string;
  targetId?: string;
  details: string;
  adminUid: string;
  adminEmail?: string;
  timestamp: string;
}

export async function recordAuditLogInFirestore(params: {
  action: string;
  targetCollection: string;
  targetId?: string;
  details: string;
}): Promise<AuditLogRecord | null> {
  const currentUser = auth.currentUser;
  if (!currentUser || !VALID_FIRESTORE_ID.test(currentUser.uid)) {
    return null;
  }
  const id = `LOG${Date.now().toString(36).toUpperCase()}_${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
  const timestamp = new Date().toISOString().slice(0, 50);
  const record: AuditLogRecord = {
    id,
    action: params.action.trim().slice(0, 100) || 'ADMIN_ACTION',
    targetCollection: params.targetCollection.trim().slice(0, 80) || 'system',
    ...(params.targetId ? { targetId: String(params.targetId).slice(0, 128) } : {}),
    details: params.details.trim().slice(0, 600) || 'Administrative update performed.',
    adminUid: currentUser.uid.slice(0, 128),
    ...(currentUser.email ? { adminEmail: currentUser.email.slice(0, 120) } : {}),
    timestamp,
  };
  try {
    await setDoc(doc(db, 'AuditLogs', id), record);
    return record;
  } catch (err) {
    if (isPermissionError(err)) {
      console.warn('AuditLog write blocked by Firestore rules:', params.action);
      return null;
    }
    return null;
  }
}

export function subscribeAuditLogs(
  onUpdate: (logs: AuditLogRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'AuditLogs'), orderBy('timestamp', 'desc'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const logs: AuditLogRecord[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: String(raw.id || d.id),
          action: String(raw.action || 'ADMIN_ACTION'),
          targetCollection: String(raw.targetCollection || 'system'),
          targetId: typeof raw.targetId === 'string' ? raw.targetId : undefined,
          details: String(raw.details || ''),
          adminUid: String(raw.adminUid || ''),
          adminEmail: typeof raw.adminEmail === 'string' ? raw.adminEmail : undefined,
          timestamp: String(raw.timestamp || new Date().toISOString()),
        };
      });
      onUpdate(logs);
    },
    (err) => onError?.(err)
  );
}

export interface DiagnosticProbeRecord {
  id: string;
  note: string;
  status: 'active' | 'verified';
  createdByUid: string;
  createdByEmail?: string;
  createdAt: string;
}

export function subscribeDiagnosticActivity(
  onUpdate: (probes: DiagnosticProbeRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'diagnostic_activity'),
    orderBy('createdAt', 'desc'),
    limit(25)
  );
  return onSnapshot(
    q,
    (snap) => {
      const probes: DiagnosticProbeRecord[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: String(raw.id || d.id),
          note: String(raw.note || ''),
          status: raw.status === 'verified' ? 'verified' : 'active',
          createdByUid: String(raw.createdByUid || ''),
          createdByEmail: typeof raw.createdByEmail === 'string' ? raw.createdByEmail : undefined,
          createdAt: String(raw.createdAt || new Date().toISOString()),
        };
      });
      onUpdate(probes);
    },
    (err) => onError?.(err)
  );
}

export async function writeDiagnosticProbeInFirestore(
  note: string = 'Admin live read/write permission check'
): Promise<DiagnosticProbeRecord> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Sign in with Firebase Auth before running a Firestore write test.');
  }
  const id = `PROBE_${Date.now().toString(36).toUpperCase()}`;
  const createdAt = new Date().toISOString().slice(0, 50);
  const record: DiagnosticProbeRecord = {
    id,
    note: note.trim().slice(0, 240) || 'Admin live read/write permission check',
    status: 'verified',
    createdByUid: currentUser.uid.slice(0, 128),
    ...(currentUser.email ? { createdByEmail: currentUser.email.slice(0, 120) } : {}),
    createdAt,
  };
  try {
    await setDoc(doc(db, 'diagnostic_activity', id), record);
    return record;
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.CREATE, `diagnostic_activity/${id}`);
    }
    throw err;
  }
}

export async function deleteDiagnosticProbeInFirestore(probeId: string): Promise<void> {
  if (!VALID_FIRESTORE_ID.test(probeId)) {
    throw new Error('Invalid diagnostic probe ID.');
  }
  try {
    await deleteDoc(doc(db, 'diagnostic_activity', probeId));
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.DELETE, `diagnostic_activity/${probeId}`);
    }
    throw err;
  }
}

function normalizeImageKeyForChapter(chapter: string, candidate?: string): CatalogImageKey {
  if (candidate && VALID_CATALOG_IMAGE_KEYS.has(candidate as CatalogImageKey)) {
    return candidate as CatalogImageKey;
  }
  const found = CATALOG_CHAPTERS.find((c) => c.chapter === chapter);
  return found?.defaultImageKey || 'momos';
}

function sanitizeCatalogItemPayload(
  item: CatalogItem,
  sortOrder?: number
): Record<string, unknown> {
  const safeImageUrl =
    typeof item.imageUrl === 'string' &&
    item.imageUrl.trim() &&
    isValidFirestoreImageUrl(item.imageUrl)
      ? item.imageUrl.trim().slice(0, MAX_FIRESTORE_IMAGE_URL_CHARS)
      : '';

  return {
    id: String(item.id).slice(0, 128),
    chapter: String(item.chapter || 'Momos').slice(0, 64),
    name: String(item.name || 'Dish').trim().slice(0, 120),
    price: Math.max(0, Math.min(500000, Math.round(Number(item.price) || 0))),
    description: String(item.description || '').trim().slice(0, 500),
    isVeg: Boolean(item.isVeg),
    isSpicy: Boolean(item.isSpicy),
    imageKey: normalizeImageKeyForChapter(item.chapter, item.imageKey),
    ...(safeImageUrl ? { imageUrl: safeImageUrl } : { imageUrl: '' }),
    inStock: item.inStock !== false,
    ...(typeof sortOrder === 'number' && Number.isFinite(sortOrder)
      ? { sortOrder: Math.max(0, Math.min(10000, Math.round(sortOrder))) }
      : {}),
    updatedAt: new Date().toISOString().slice(0, 50),
  };
}

function sanitizeGamingRates(raw?: Partial<GamingRates> | null): GamingRates {
  return {
    pool15Price: resolveNonNegativeRate(raw?.pool15Price, DEFAULT_GAMING_RATES.pool15Price),
    pool30Price: resolveNonNegativeRate(raw?.pool30Price, DEFAULT_GAMING_RATES.pool30Price),
    ps5HourlyPrice: resolveNonNegativeRate(
      raw?.ps5HourlyPrice,
      DEFAULT_GAMING_RATES.ps5HourlyPrice
    ),
  };
}

function sanitizeVenueSettings(raw?: Partial<VenueSettings> | null): VenueSettings {
  const merged = { ...DEFAULT_VENUE_SETTINGS, ...(raw || {}) };
  const rawLastOrder = String(merged.kitchenLastOrder || DEFAULT_VENUE_SETTINGS.kitchenLastOrder)
    .trim()
    .slice(0, 40);
  const kitchenLastOrder =
    rawLastOrder === '9:30 PM' ? DEFAULT_VENUE_SETTINGS.kitchenLastOrder : rawLastOrder;

  return {
    openingTime: String(merged.openingTime || DEFAULT_VENUE_SETTINGS.openingTime).trim().slice(0, 40),
    closingTime: String(merged.closingTime || DEFAULT_VENUE_SETTINGS.closingTime).trim().slice(0, 40),
    kitchenLastOrder,
    whatsappNumber: String(merged.whatsappNumber || DEFAULT_VENUE_SETTINGS.whatsappNumber)
      .trim()
      .slice(0, 30),
    address: normalizeVenueAddress(merged.address),
    instagramHandle: String(merged.instagramHandle || DEFAULT_VENUE_SETTINGS.instagramHandle)
      .trim()
      .slice(0, 60),
    instagramUrl: String(merged.instagramUrl || DEFAULT_VENUE_SETTINGS.instagramUrl)
      .trim()
      .slice(0, 300),
    youtubeUrl: String(merged.youtubeUrl || DEFAULT_VENUE_SETTINGS.youtubeUrl).trim().slice(0, 300),
    facebookUrl: String(merged.facebookUrl || DEFAULT_VENUE_SETTINGS.facebookUrl).trim().slice(0, 300),
  };
}

function mapFirestoreCatalogItem(
  docId: string,
  data: Record<string, unknown>
): CatalogItem & { sortOrder?: number } {
  const chapter = String(data.chapter || 'Momos');
  return {
    id: String(data.id || docId),
    chapter,
    name: String(data.name || 'Menu Item'),
    price: Math.max(0, Number(data.price) || 0),
    description: String(data.description || ''),
    isVeg: Boolean(data.isVeg),
    isSpicy: Boolean(data.isSpicy),
    imageKey: normalizeImageKeyForChapter(chapter, String(data.imageKey || '')),
    imageUrl: typeof data.imageUrl === 'string' && data.imageUrl.trim() ? data.imageUrl : undefined,
    inStock: data.inStock !== false,
    sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : undefined,
  };
}

function isLegacySeedCatalog(items: ReadonlyArray<{ id: string }>): boolean {
  return items.length > 0 && items.every((it) => /^bm-\d+$/.test(String(it.id || '')));
}

const DEFAULT_CATALOG_BY_ID = new Map(DEFAULT_CATALOG_ITEMS.map((it) => [it.id, it]));

function normalizeBuiltInItemChapter(
  item: CatalogItem & { sortOrder?: number }
): CatalogItem & { sortOrder?: number } {
  const canonical = DEFAULT_CATALOG_BY_ID.get(item.id);
  if (!canonical) return item;
  return {
    ...item,
    chapter: canonical.chapter,
  };
}

function mergeCatalogWithDefaults(
  docs: Array<CatalogItem & { sortOrder?: number }>
): CatalogItem[] {
  const byId = new Map<string, CatalogItem & { sortOrder?: number }>();
  for (const rawDoc of docs) {
    const normalized = normalizeBuiltInItemChapter(rawDoc);
    byId.set(normalized.id, normalized);
  }
  for (const defItem of DEFAULT_CATALOG_ITEMS) {
    if (!byId.has(defItem.id)) {
      byId.set(defItem.id, defItem);
    }
  }
  return sortCatalogItems(Array.from(byId.values()));
}

function sortCatalogItems(items: Array<CatalogItem & { sortOrder?: number }>): CatalogItem[] {
  const defaultIdxMap = new Map<string, number>();
  DEFAULT_CATALOG_ITEMS.forEach((it, idx) => defaultIdxMap.set(it.id, idx));

  return [...items]
    .sort((a, b) => {
      const aSort =
        typeof a.sortOrder === 'number'
          ? a.sortOrder
          : defaultIdxMap.get(a.id) ?? 5000;
      const bSort =
        typeof b.sortOrder === 'number'
          ? b.sortOrder
          : defaultIdxMap.get(b.id) ?? 5000;
      if (aSort !== bSort) return aSort - bSort;
      return a.name.localeCompare(b.name);
    })
    .map(({ sortOrder: _unused, ...clean }) => clean);
}

export interface PublicCatalogState {
  items: CatalogItem[];
  gamingRates: GamingRates;
  venueSettings: VenueSettings;
  loungePerfMonitorEnabled: boolean;
  hiddenInstagramIds: string[];
  catalogSeeded: boolean;
}

export function subscribePublicCatalog(
  onUpdate: (state: PublicCatalogState) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  let latestConfig: Record<string, unknown> | null = null;
  let latestDocs: Array<CatalogItem & { sortOrder?: number }> = [];
  let hasDocsSnapshot = false;

  const emit = () => {
    const gamingRates = sanitizeGamingRates(
      (latestConfig?.gamingRates as Partial<GamingRates> | undefined) || undefined
    );
    const venueSettings = sanitizeVenueSettings(
      (latestConfig?.venueSettings as Partial<VenueSettings> | undefined) || undefined
    );
    const loungePerfMonitorEnabled = Boolean(latestConfig?.loungePerfMonitorEnabled);
    const hiddenInstagramIds = Array.isArray(latestConfig?.hiddenInstagramIds)
      ? latestConfig.hiddenInstagramIds.filter((x): x is string => typeof x === 'string')
      : [];
    const catalogSeeded = Boolean(latestConfig?.catalogSeeded);

    const items =
      hasDocsSnapshot &&
      (latestDocs.length > 0 || catalogSeeded) &&
      !isLegacySeedCatalog(latestDocs)
        ? mergeCatalogWithDefaults(latestDocs)
        : DEFAULT_CATALOG_ITEMS;

    onUpdate({
      items,
      gamingRates,
      venueSettings,
      loungePerfMonitorEnabled,
      hiddenInstagramIds,
      catalogSeeded,
    });
  };

  const unsubConfig = onSnapshot(
    doc(db, 'site_config', 'public'),
    (snap) => {
      latestConfig = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
      emit();
    },
    (err) => onError?.(err)
  );

  const unsubCatalog = onSnapshot(
    collection(db, 'catalog_items'),
    (snap) => {
      hasDocsSnapshot = true;
      latestDocs = snap.docs.map((d) =>
        mapFirestoreCatalogItem(d.id, d.data() as Record<string, unknown>)
      );
      emit();
    },
    (err) => onError?.(err)
  );

  return () => {
    unsubConfig();
    unsubCatalog();
  };
}

export async function fetchPublicCatalogFromFirestore(): Promise<PublicCatalogState> {
  const [cfgSnap, itemsSnap] = await Promise.all([
    getDoc(doc(db, 'site_config', 'public')),
    getDocs(collection(db, 'catalog_items')),
  ]);
  const cfgData = cfgSnap.exists() ? (cfgSnap.data() as Record<string, unknown>) : null;
  const catalogSeeded = Boolean(cfgData?.catalogSeeded);
  const mappedDocs = itemsSnap.docs.map((d) =>
    mapFirestoreCatalogItem(d.id, d.data() as Record<string, unknown>)
  );

  return {
    items:
      (mappedDocs.length > 0 || catalogSeeded) && !isLegacySeedCatalog(mappedDocs)
        ? mergeCatalogWithDefaults(mappedDocs)
        : DEFAULT_CATALOG_ITEMS,
    gamingRates: sanitizeGamingRates(cfgData?.gamingRates as Partial<GamingRates> | undefined),
    venueSettings: sanitizeVenueSettings(
      cfgData?.venueSettings as Partial<VenueSettings> | undefined
    ),
    loungePerfMonitorEnabled: Boolean(cfgData?.loungePerfMonitorEnabled),
    hiddenInstagramIds: Array.isArray(cfgData?.hiddenInstagramIds)
      ? cfgData.hiddenInstagramIds.filter((x): x is string => typeof x === 'string')
      : [],
    catalogSeeded,
  };
}

export async function ensureCatalogSeededInFirestore(): Promise<void> {
  const cfgRef = doc(db, 'site_config', 'public');
  const [cfgSnap, itemsSnap] = await Promise.all([
    getDoc(cfgRef),
    getDocs(collection(db, 'catalog_items')),
  ]);
  const cfgData = cfgSnap.exists() ? (cfgSnap.data() as Record<string, unknown>) : null;
  const legacyOnly = isLegacySeedCatalog(itemsSnap.docs.map((d) => ({ id: d.id })));
  const existingMap = new Map(
    itemsSnap.docs.map((d) => [d.id, d.data() as Record<string, unknown>])
  );
  const missingDefaults = DEFAULT_CATALOG_ITEMS.filter((it) => !existingMap.has(it.id));
  const chapterDrifts = DEFAULT_CATALOG_ITEMS.filter((it) => {
    const existing = existingMap.get(it.id);
    return existing && String(existing.chapter || '') !== it.chapter;
  });

  if (!legacyOnly && Boolean(cfgData?.catalogSeeded) && missingDefaults.length === 0 && chapterDrifts.length === 0) {
    return;
  }

  const batch = writeBatch(db);
  const nowIso = new Date().toISOString().slice(0, 50);

  if (legacyOnly) {
    itemsSnap.docs.forEach((d) => {
      batch.delete(d.ref);
    });
    DEFAULT_CATALOG_ITEMS.forEach((item, idx) => {
      batch.set(doc(db, 'catalog_items', item.id), sanitizeCatalogItemPayload(item, idx));
    });
  } else {
    DEFAULT_CATALOG_ITEMS.forEach((item, idx) => {
      if (!existingMap.has(item.id)) {
        batch.set(doc(db, 'catalog_items', item.id), sanitizeCatalogItemPayload(item, idx));
      } else if (String(existingMap.get(item.id)?.chapter || '') !== item.chapter) {
        batch.update(doc(db, 'catalog_items', item.id), {
          chapter: item.chapter,
          sortOrder: idx,
          updatedAt: nowIso,
        });
      }
    });
  }

  batch.set(
    cfgRef,
    {
      gamingRates: sanitizeGamingRates(cfgData?.gamingRates as Partial<GamingRates> | undefined),
      venueSettings: sanitizeVenueSettings(
        cfgData?.venueSettings as Partial<VenueSettings> | undefined
      ),
      loungePerfMonitorEnabled: Boolean(cfgData?.loungePerfMonitorEnabled),
      hiddenInstagramIds: Array.isArray(cfgData?.hiddenInstagramIds)
        ? cfgData.hiddenInstagramIds.filter((x): x is string => typeof x === 'string')
        : [],
      catalogSeeded: true,
      updatedAt: nowIso,
    },
    { merge: true }
  );

  try {
    await batch.commit();
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, 'catalog_items');
    }
    throw err;
  }
}

export async function saveCatalogItemInFirestore(
  item: CatalogItem,
  sortOrder?: number
): Promise<CatalogItem[]> {
  if (!VALID_FIRESTORE_ID.test(item.id)) {
    throw new Error('Invalid catalog item ID.');
  }
  if (item.imageUrl && !isValidFirestoreImageUrl(item.imageUrl)) {
    throw new Error(
      'Image URL or photo exceeds size limit or uses an unsupported format.'
    );
  }
  await ensureCatalogSeededInFirestore();
  try {
    await setDoc(
      doc(db, 'catalog_items', item.id),
      sanitizeCatalogItemPayload(item, sortOrder),
      { merge: true }
    );
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, `catalog_items/${item.id}`);
    }
    throw err;
  }
  void recordAuditLogInFirestore({
    action: 'UPDATE_MENU_ITEM',
    targetCollection: 'catalog_items',
    targetId: item.id,
    details: `${item.name} — ₹${Math.round(Number(item.price) || 0)} (${item.inStock === false ? 'Sold Out' : 'In Stock'})`,
  });
  const latest = await fetchPublicCatalogFromFirestore();
  return latest.items;
}

export async function createCatalogItemInFirestore(payload: {
  name: string;
  chapter: string;
  price: number;
  isVeg: boolean;
  isSpicy: boolean;
  description: string;
  imageUrl?: string;
}): Promise<CatalogItem[]> {
  if (payload.imageUrl && !isValidFirestoreImageUrl(payload.imageUrl)) {
    throw new Error(
      'Image URL or photo exceeds size limit or uses an unsupported format.'
    );
  }
  await ensureCatalogSeededInFirestore();
  const existing = await fetchPublicCatalogFromFirestore();
  const id = `bm_custom_${Date.now().toString(36)}`;
  const item: CatalogItem = {
    id,
    chapter: payload.chapter,
    name: payload.name.trim(),
    price: Math.max(0, Math.round(Number(payload.price) || 0)),
    description: payload.description.trim(),
    isVeg: Boolean(payload.isVeg),
    isSpicy: Boolean(payload.isSpicy),
    imageKey: normalizeImageKeyForChapter(payload.chapter),
    imageUrl: payload.imageUrl?.trim() || undefined,
    inStock: true,
  };
  try {
    await setDoc(
      doc(db, 'catalog_items', id),
      sanitizeCatalogItemPayload(item, existing.items.length + 100)
    );
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.CREATE, `catalog_items/${id}`);
    }
    throw err;
  }
  void recordAuditLogInFirestore({
    action: 'CREATE_MENU_ITEM',
    targetCollection: 'catalog_items',
    targetId: id,
    details: `Added ${item.name} (${item.chapter}) at ₹${item.price}`,
  });
  const latest = await fetchPublicCatalogFromFirestore();
  return latest.items;
}

export async function deleteCatalogItemInFirestore(itemId: string): Promise<CatalogItem[]> {
  if (!VALID_FIRESTORE_ID.test(itemId)) {
    throw new Error('Invalid catalog item ID.');
  }
  await ensureCatalogSeededInFirestore();
  try {
    await deleteDoc(doc(db, 'catalog_items', itemId));
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.DELETE, `catalog_items/${itemId}`);
    }
    throw err;
  }
  void recordAuditLogInFirestore({
    action: 'DELETE_MENU_ITEM',
    targetCollection: 'catalog_items',
    targetId: itemId,
    details: `Removed catalog item ${itemId}`,
  });
  const latest = await fetchPublicCatalogFromFirestore();
  return latest.items;
}

export async function saveGamingRatesInFirestore(rates: GamingRates): Promise<GamingRates> {
  const clean = sanitizeGamingRates(rates);
  try {
    await setDoc(
      doc(db, 'site_config', 'public'),
      {
        gamingRates: clean,
        updatedAt: new Date().toISOString().slice(0, 50),
      },
      { merge: true }
    );
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, 'site_config/public');
    }
    throw err;
  }
  void recordAuditLogInFirestore({
    action: 'UPDATE_GAMING_RATES',
    targetCollection: 'site_config',
    targetId: 'public',
    details: `8-Ball 15m ₹${clean.pool15Price} · 30m ₹${clean.pool30Price} · PS5/hr ₹${clean.ps5HourlyPrice}`,
  });
  return clean;
}

export async function saveVenueSettingsInFirestore(
  settings: VenueSettings
): Promise<VenueSettings> {
  const clean = sanitizeVenueSettings(settings);
  try {
    await setDoc(
      doc(db, 'site_config', 'public'),
      {
        venueSettings: clean,
        updatedAt: new Date().toISOString().slice(0, 50),
      },
      { merge: true }
    );
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, 'site_config/public');
    }
    throw err;
  }
  void recordAuditLogInFirestore({
    action: 'UPDATE_VENUE_SETTINGS',
    targetCollection: 'site_config',
    targetId: 'public',
    details: `Updated timings (${clean.openingTime}–${clean.closingTime}) & venue contact settings`,
  });
  return clean;
}

export async function savePerfMonitorInFirestore(enabled: boolean): Promise<boolean> {
  const clean = Boolean(enabled);
  try {
    await setDoc(
      doc(db, 'site_config', 'public'),
      {
        loungePerfMonitorEnabled: clean,
        updatedAt: new Date().toISOString().slice(0, 50),
      },
      { merge: true }
    );
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, 'site_config/public');
    }
    throw err;
  }
  void recordAuditLogInFirestore({
    action: 'TOGGLE_FPS_MONITOR',
    targetCollection: 'site_config',
    targetId: 'public',
    details: `3D Lounge FPS monitor ${clean ? 'enabled' : 'disabled'}`,
  });
  return clean;
}

export function subscribeInstagramReels(
  onUpdate: (merged: {
    visibleReels: InstagramReelRecord[];
    allReels: InstagramReelRecord[];
    hiddenDefaultCount: number;
  }) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  let hiddenIds: string[] = [];
  let reelDocs: Partial<InstagramReelRecord>[] = [];

  const emit = () => {
    onUpdate(mergeInstagramReels(reelDocs, hiddenIds));
  };

  const unsubConfig = onSnapshot(
    doc(db, 'site_config', 'public'),
    (snap) => {
      const data = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
      hiddenIds = Array.isArray(data?.hiddenInstagramIds)
        ? data.hiddenInstagramIds.filter((x): x is string => typeof x === 'string')
        : [];
      emit();
    },
    (err) => onError?.(err)
  );

  const unsubReels = onSnapshot(
    collection(db, 'instagram_reels'),
    (snap) => {
      reelDocs = snap.docs.map((d) => ({
        ...(d.data() as Partial<InstagramReelRecord>),
        id: d.id,
      }));
      emit();
    },
    (err) => onError?.(err)
  );

  return () => {
    unsubConfig();
    unsubReels();
  };
}

export async function fetchInstagramReelsFromFirestore(): Promise<{
  visibleReels: InstagramReelRecord[];
  allReels: InstagramReelRecord[];
  hiddenDefaultCount: number;
}> {
  const [cfgSnap, reelsSnap] = await Promise.all([
    getDoc(doc(db, 'site_config', 'public')),
    getDocs(collection(db, 'instagram_reels')),
  ]);
  const cfgData = cfgSnap.exists() ? (cfgSnap.data() as Record<string, unknown>) : null;
  const hiddenIds = Array.isArray(cfgData?.hiddenInstagramIds)
    ? cfgData.hiddenInstagramIds.filter((x): x is string => typeof x === 'string')
    : [];
  const reelDocs = reelsSnap.docs.map((d) => ({
    ...(d.data() as Partial<InstagramReelRecord>),
    id: d.id,
  }));
  return mergeInstagramReels(reelDocs, hiddenIds);
}

export async function addInstagramReelInFirestore(payload: {
  reelUrl: string;
  thumbnailUrl?: string;
  category?: string;
  duration?: string;
  imageKey?: VenueImageKey;
  caption?: string;
}) {
  const cleanUrl = payload.reelUrl.trim().slice(0, 500);
  if (!cleanUrl) {
    throw new Error('Please enter a valid Instagram Reel URL.');
  }
  if (payload.thumbnailUrl && !isValidFirestoreImageUrl(payload.thumbnailUrl)) {
    throw new Error('Reel poster image exceeds allowed size or format.');
  }
  const id = `ig_custom_${Date.now().toString(36)}`;
  const nowIso = new Date().toISOString().slice(0, 50);
  const safeImageKey: VenueImageKey =
    payload.imageKey && VALID_REEL_IMAGE_KEYS.has(payload.imageKey)
      ? payload.imageKey
      : 'tandoor';
  const embedUrl = normalizeInstagramEmbedUrl(cleanUrl);
  const safePoster = payload.thumbnailUrl?.trim()
    ? payload.thumbnailUrl.trim().slice(0, MAX_FIRESTORE_IMAGE_URL_CHARS)
    : '';

  const docData: Record<string, unknown> = {
    id,
    reelUrl: cleanUrl,
    permalink: cleanUrl,
    category: (payload.category?.trim() || 'Featured Reel').slice(0, 100),
    caption: (
      payload.caption?.trim() ||
      'Fresh reel straight from @hotandspicy_aa kitchen & gaming lounge.'
    ).slice(0, 500),
    imageKey: safeImageKey,
    ...(safePoster ? { thumbnailUrl: safePoster } : {}),
    ...(embedUrl ? { embedUrl } : {}),
    mediaType: 'REEL',
    duration: (payload.duration?.trim() || '0:25').slice(0, 20),
    views: 1200,
    likes: 310,
    comments: 24,
    isCustom: true,
    timestamp: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'instagram_reels', id), docData);
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.CREATE, `instagram_reels/${id}`);
    }
    throw err;
  }
  void recordAuditLogInFirestore({
    action: 'ADD_INSTAGRAM_REEL',
    targetCollection: 'instagram_reels',
    targetId: id,
    details: `Added reel ${cleanUrl}`,
  });
  return fetchInstagramReelsFromFirestore();
}

export async function saveReelPosterInFirestore(reelId: string, thumbnailUrl: string) {
  if (!VALID_FIRESTORE_ID.test(reelId)) {
    throw new Error('Invalid Reel ID.');
  }
  const cleanPoster = thumbnailUrl.trim();
  if (cleanPoster && !isValidFirestoreImageUrl(cleanPoster)) {
    throw new Error('Reel poster image exceeds allowed size or format.');
  }

  const reelRef = doc(db, 'instagram_reels', reelId);
  const snap = await getDoc(reelRef);
  const builtIn = DEFAULT_BUILT_IN_REELS.find((r) => r.id === reelId);
  const nowIso = new Date().toISOString().slice(0, 50);

  if (snap.exists()) {
    await updateDoc(reelRef, {
      thumbnailUrl: cleanPoster.slice(0, MAX_FIRESTORE_IMAGE_URL_CHARS),
      updatedAt: nowIso,
    });
  } else if (builtIn) {
    await setDoc(reelRef, {
      id: builtIn.id,
      category: builtIn.category.slice(0, 100),
      imageKey: builtIn.imageKey,
      permalink: builtIn.permalink,
      caption: builtIn.caption.slice(0, 500),
      mediaType: builtIn.mediaType || 'REEL',
      ...(builtIn.duration ? { duration: builtIn.duration } : {}),
      thumbnailUrl: cleanPoster.slice(0, MAX_FIRESTORE_IMAGE_URL_CHARS),
      isCustom: false,
      updatedAt: nowIso,
    });
  } else {
    throw new Error('Reel could not be found.');
  }

  void recordAuditLogInFirestore({
    action: 'UPDATE_REEL_POSTER',
    targetCollection: 'instagram_reels',
    targetId: reelId,
    details: cleanPoster ? `Updated custom poster for reel ${reelId}` : `Cleared custom poster for reel ${reelId}`,
  });

  return fetchInstagramReelsFromFirestore();
}

export async function deleteInstagramReelInFirestore(reelId: string) {
  if (!VALID_FIRESTORE_ID.test(reelId)) {
    throw new Error('Invalid Reel ID.');
  }
  const isBuiltIn = DEFAULT_BUILT_IN_REELS.some((r) => r.id === reelId);
  if (isBuiltIn) {
    const cfgRef = doc(db, 'site_config', 'public');
    const snap = await getDoc(cfgRef);
    const data = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
    const existingHidden = Array.isArray(data.hiddenInstagramIds)
      ? data.hiddenInstagramIds.filter((x): x is string => typeof x === 'string')
      : [];
    if (!existingHidden.includes(reelId)) {
      const nextHidden = [...existingHidden, reelId].slice(0, 50);
      await setDoc(
        cfgRef,
        {
          hiddenInstagramIds: nextHidden,
          updatedAt: new Date().toISOString().slice(0, 50),
        },
        { merge: true }
      );
    }
    void recordAuditLogInFirestore({
      action: 'HIDE_INSTAGRAM_REEL',
      targetCollection: 'site_config',
      targetId: reelId,
      details: `Hid built-in Instagram reel ${reelId}`,
    });
    return fetchInstagramReelsFromFirestore();
  }

  await deleteDoc(doc(db, 'instagram_reels', reelId));
  void recordAuditLogInFirestore({
    action: 'DELETE_INSTAGRAM_REEL',
    targetCollection: 'instagram_reels',
    targetId: reelId,
    details: `Deleted custom Instagram reel ${reelId}`,
  });
  return fetchInstagramReelsFromFirestore();
}

export async function restoreDefaultInstagramReelsInFirestore() {
  await setDoc(
    doc(db, 'site_config', 'public'),
    {
      hiddenInstagramIds: [],
      updatedAt: new Date().toISOString().slice(0, 50),
    },
    { merge: true }
  );
  void recordAuditLogInFirestore({
    action: 'RESTORE_DEFAULT_REELS',
    targetCollection: 'site_config',
    targetId: 'public',
    details: 'Restored all default built-in Instagram showcase reels',
  });
  return fetchInstagramReelsFromFirestore();
}

export interface AdminDashboardSnapshot {
  orders: AdminOrderRecord[];
  reservations: AdminReservationRecord[];
  customers: AdminCustomerRecord[];
  stats: AdminStatsSummary;
  allReels: InstagramReelRecord[];
  hiddenDefaultCount: number;
}

function normalizeOrderStatus(raw: unknown): AdminOrderRecord['status'] {
  const s = String(raw || 'Pending');
  if (s === 'Preparing' || s === 'Ready' || s === 'Completed' || s === 'Cancelled') return s;
  if (s === 'Delivered') return 'Completed';
  return 'Pending';
}

function normalizeBookingStatus(raw: unknown): AdminReservationRecord['status'] {
  const s = String(raw || 'Confirmed');
  if (s === 'Completed' || s === 'Cancelled') return s;
  return 'Confirmed';
}

export async function fetchAdminDashboardFromFirestore(
  gamingRatesFallback: GamingRates = DEFAULT_GAMING_RATES
): Promise<AdminDashboardSnapshot> {
  try {
    const [usersSnap, ordersSnap, bookingsSnap, cfgSnap, reelsSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'orders')),
      getDocs(collection(db, 'bookings')),
      getDoc(doc(db, 'site_config', 'public')),
      getDocs(collection(db, 'instagram_reels')),
    ]);

    const users: FirestoreUserRecord[] = usersSnap.docs.map((d) => {
      const u = d.data() as Record<string, unknown>;
      return {
        uid: String(u.uid || d.id),
        name: String(u.name || 'Hot & Spicy Guest'),
        email: String(u.email || ''),
        phone: typeof u.phone === 'string' ? u.phone : '',
        phoneVerified: Boolean(u.phoneVerified),
        authProvider:
          u.authProvider === 'google' || u.authProvider === 'phone' ? u.authProvider : 'email',
        address: typeof u.address === 'string' ? u.address : '',
        is18Plus: Boolean(u.is18Plus),
        loyaltyPoints: typeof u.loyaltyPoints === 'number' ? u.loyaltyPoints : undefined,
        earnedPoints: typeof u.earnedPoints === 'number' ? u.earnedPoints : undefined,
        spentPoints: typeof u.spentPoints === 'number' ? u.spentPoints : undefined,
        loyaltyTier: typeof u.loyaltyTier === 'string' ? u.loyaltyTier : undefined,
        createdAt: typeof u.createdAt === 'string' ? u.createdAt : '',
        lastLoginAt: typeof u.lastLoginAt === 'string' ? u.lastLoginAt : '',
      };
    });

    const orders: AdminOrderRecord[] = ordersSnap.docs
      .map((d) => {
        const o = d.data() as Record<string, unknown>;
        return {
          id: String(o.id || d.id),
          userId: typeof o.userId === 'string' ? o.userId : undefined,
          customerEmail: typeof o.customerEmail === 'string' ? o.customerEmail : undefined,
          customerName: String(o.customerName || 'Guest'),
          phone: String(o.phone || ''),
          address: String(o.address || ''),
          diningMode: normalizeDiningMode(o.diningMode),
          itemsSummary: String(o.itemsSummary || ''),
          subtotal: Math.max(0, Number(o.subtotal) || 0),
          status: normalizeOrderStatus(o.status),
          createdAt: String(o.createdAt || new Date().toISOString()),
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const reservations: AdminReservationRecord[] = bookingsSnap.docs
      .map((d) => {
        const r = d.data() as Record<string, unknown>;
        return {
          id: String(r.id || d.id),
          userId: typeof r.userId === 'string' ? r.userId : undefined,
          name: String(r.name || 'Guest'),
          phone: String(r.phone || ''),
          address: String(r.address || ''),
          bookingType: String(r.bookingType || 'ps5'),
          poolDuration: typeof r.poolDuration === 'string' ? r.poolDuration : undefined,
          date: String(r.date || ''),
          timeSlot: String(r.timeSlot || ''),
          guests: Math.max(1, Number(r.guests) || 2),
          status: normalizeBookingStatus(r.status),
          createdAt: String(r.createdAt || new Date().toISOString()),
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const cfgData = cfgSnap.exists() ? (cfgSnap.data() as Record<string, unknown>) : null;
    const gamingRates = sanitizeGamingRates(
      (cfgData?.gamingRates as Partial<GamingRates> | undefined) || gamingRatesFallback
    );
    const hiddenIds = Array.isArray(cfgData?.hiddenInstagramIds)
      ? cfgData.hiddenInstagramIds.filter((x): x is string => typeof x === 'string')
      : [];
    const reelDocs = reelsSnap.docs.map((d) => ({
      ...(d.data() as Partial<InstagramReelRecord>),
      id: d.id,
    }));
    const reelsMerged = mergeInstagramReels(reelDocs, hiddenIds);

    const customers = buildAdminCustomers(users, orders, reservations);
    const stats = computeAdminStats(orders, reservations, customers, gamingRates);

    return {
      orders,
      reservations,
      customers,
      stats,
      allReels: reelsMerged.allReels,
      hiddenDefaultCount: reelsMerged.hiddenDefaultCount,
    };
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.LIST, 'admin/dashboard');
    }
    throw err;
  }
}

export async function updateOrderStatusInFirestore(
  orderId: string,
  status: AdminOrderRecord['status']
): Promise<void> {
  if (!VALID_FIRESTORE_ID.test(orderId)) {
    throw new Error('Invalid order ID.');
  }
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      updatedAt: new Date().toISOString().slice(0, 50),
    });
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
    throw err;
  }
  void recordAuditLogInFirestore({
    action: 'UPDATE_ORDER_STATUS',
    targetCollection: 'orders',
    targetId: orderId,
    details: `Order #${orderId} status changed to ${status}`,
  });
}

export async function updateBookingStatusInFirestore(
  bookingId: string,
  status: AdminReservationRecord['status']
): Promise<void> {
  if (!VALID_FIRESTORE_ID.test(bookingId)) {
    throw new Error('Invalid booking ID.');
  }
  try {
    await updateDoc(doc(db, 'bookings', bookingId), { status });
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
    }
    throw err;
  }
  void recordAuditLogInFirestore({
    action: 'UPDATE_BOOKING_STATUS',
    targetCollection: 'bookings',
    targetId: bookingId,
    details: `Booking #${bookingId} marked ${status}`,
  });
}

export async function clearBookingsInFirestore(bookingIds: string[]): Promise<number> {
  const validIds = bookingIds.filter((id) => VALID_FIRESTORE_ID.test(id));
  if (validIds.length === 0) return 0;

  try {
    for (let i = 0; i < validIds.length; i += 400) {
      const batch = writeBatch(db);
      for (const id of validIds.slice(i, i + 400)) {
        batch.delete(doc(db, 'bookings', id));
      }
      await batch.commit();
    }
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.DELETE, 'bookings');
    }
    throw err;
  }

  void recordAuditLogInFirestore({
    action: 'CLEAR_BOOKINGS',
    targetCollection: 'bookings',
    targetId: `${validIds.length}_records`,
    details: `Cleared ${validIds.length} completed/cancelled reservation${validIds.length === 1 ? '' : 's'}`,
  });
  return validIds.length;
}

export async function createWalkInOrderInFirestore(payload: {
  customerName: string;
  phone: string;
  address: string;
  diningMode: 'dine-in' | 'takeaway' | 'delivery';
  itemsSummary: string;
  subtotal: number;
  status: 'Pending' | 'Preparing' | 'Completed';
}): Promise<AdminOrderRecord> {
  const orderId = `HSW${Date.now().toString(36).toUpperCase()}`;
  const nowIso = new Date().toISOString().slice(0, 50);
  const resolvedMode = normalizeDiningMode(payload.diningMode);
  const safeAddress =
    payload.address.trim() ||
    (resolvedMode === 'dine-in'
      ? 'Lounge Table'
      : resolvedMode === 'delivery'
      ? 'Delivery Address'
      : 'Takeaway Counter');

  const docData = {
    id: orderId,
    userId: 'walkin',
    customerName: payload.customerName.trim().slice(0, 100),
    phone: payload.phone.trim().slice(0, 20),
    address: safeAddress.slice(0, 250),
    diningMode: resolvedMode,
    itemsSummary: payload.itemsSummary.slice(0, 2000),
    subtotal: Math.max(0, Math.min(500000, Math.round(Number(payload.subtotal) || 0))),
    status: payload.status,
    is18Confirmed: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'orders', orderId), docData);
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
    }
    throw err;
  }

  void recordAuditLogInFirestore({
    action: 'CREATE_WALKIN_ORDER',
    targetCollection: 'orders',
    targetId: orderId,
    details: `Logged walk-in order for ${docData.customerName} (₹${docData.subtotal})`,
  });

  return {
    id: docData.id,
    userId: docData.userId,
    customerName: docData.customerName,
    phone: docData.phone,
    address: docData.address,
    diningMode: docData.diningMode,
    itemsSummary: docData.itemsSummary,
    subtotal: docData.subtotal,
    status: docData.status,
    createdAt: docData.createdAt,
  };
}

export async function fetchCustomerSessionFromFirestore(
  fbUser: User,
  overrides?: {
    name?: string;
    phone?: string;
    address?: string;
    is18Plus?: boolean;
    authProvider?: 'email' | 'phone' | 'google';
    dietaryPreference?: DietaryPreference;
  }
): Promise<{
  user: UserProfile;
  orders: UserOrderRecord[];
  bookings: ReservationRequest[];
  loyalty: LoyaltySummary;
  isNewProfile: boolean;
}> {
  const uid = fbUser.uid;
  const userRef = doc(db, 'users', uid);

  const [userSnap, ordersSnap, bookingsSnap, vouchersSnap] = await Promise.all([
    getDoc(userRef),
    getDocs(query(collection(db, 'orders'), where('userId', '==', uid))),
    getDocs(query(collection(db, 'bookings'), where('userId', '==', uid))),
    getDocs(collection(db, 'users', uid, 'vouchers')),
  ]);

  const nowIso = new Date().toISOString().slice(0, 50);
  const existingData = userSnap.exists() ? (userSnap.data() as Record<string, unknown>) : null;
  const isNewProfile = !existingData;

  const orders: UserOrderRecord[] = ordersSnap.docs
    .map((d) => {
      const o = d.data() as Record<string, unknown>;
      return {
        id: String(o.id || d.id),
        userId: String(o.userId || uid),
        customerName: String(o.customerName || 'Guest'),
        phone: String(o.phone || ''),
        address: String(o.address || ''),
        diningMode: normalizeDiningMode(o.diningMode),
        itemsSummary: String(o.itemsSummary || ''),
        subtotal: Math.max(0, Number(o.subtotal) || 0),
        status: normalizeOrderStatus(o.status),
        is18Confirmed: Boolean(o.is18Confirmed),
        createdAt: String(o.createdAt || nowIso),
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const bookings: ReservationRequest[] = bookingsSnap.docs
    .map((d) => {
      const b = d.data() as Record<string, unknown>;
      const bookingType: ReservationRequest['bookingType'] =
        b.bookingType === 'pool' || b.bookingType === 'dining' || b.bookingType === 'combo_deal'
          ? b.bookingType
          : 'ps5';
      const poolDuration: ReservationRequest['poolDuration'] =
        b.poolDuration === '15min' || b.poolDuration === '30min' ? b.poolDuration : undefined;
      return {
        id: String(b.id || d.id),
        userId: String(b.userId || uid),
        name: String(b.name || 'Guest'),
        phone: String(b.phone || ''),
        address: typeof b.address === 'string' ? b.address : '',
        bookingType,
        poolDuration,
        date: String(b.date || ''),
        timeSlot: String(b.timeSlot || ''),
        guests: Math.max(1, Number(b.guests) || 2),
        specialRequests: typeof b.specialRequests === 'string' ? b.specialRequests : '',
        voucherCode: typeof b.voucherCode === 'string' ? b.voucherCode : undefined,
        discountAmount: typeof b.discountAmount === 'number' ? b.discountAmount : undefined,
        rewardTitle: typeof b.rewardTitle === 'string' ? b.rewardTitle : undefined,
        status: normalizeBookingStatus(b.status),
        is18Confirmed: Boolean(b.is18Confirmed),
        createdAt: String(b.createdAt || nowIso),
      };
    })
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

  const usedVoucherBookings = new Map<string, ReservationRequest>();
  for (const b of bookings) {
    if (b.voucherCode && b.status !== 'Cancelled') {
      usedVoucherBookings.set(b.voucherCode, b);
    }
  }

  const vouchers: LoyaltyRewardVoucher[] = vouchersSnap.docs
    .map((d) => {
      const v = d.data() as Record<string, unknown>;
      const code = String(v.code || '');
      const usedBy = usedVoucherBookings.get(code);
      const redeemedAt = String(v.createdAt || nowIso);
      const category: LoyaltyRewardVoucher['category'] =
        v.category === 'dining' || v.category === 'ps5' || v.category === 'pool'
          ? v.category
          : 'any';
      return {
        id: String(v.id || d.id),
        userId: uid,
        code,
        rewardId: String(v.rewardId || ''),
        title: String(v.title || 'Loyalty Reward'),
        category,
        discountAmount: Math.max(0, Number(v.discountAmount) || 0),
        pointsCost: Math.max(0, Number(v.pointsCost) || 0),
        status: usedBy ? ('used' as const) : ('active' as const),
        redeemedAt,
        usedBookingId: usedBy?.id,
        usedAt: usedBy?.createdAt,
      };
    })
    .sort((a, b) => new Date(b.redeemedAt).getTime() - new Date(a.redeemedAt).getTime());

  const calc = calculateLoyaltyFromOrders(orders, vouchers);
  const loyalty: LoyaltySummary = {
    earnedPoints: calc.earnedPoints,
    spentPoints: calc.spentPoints,
    availablePoints: calc.availablePoints,
    vouchers,
  };

  const providerId = fbUser.providerData?.[0]?.providerId || '';
  const inferredProvider: 'email' | 'phone' | 'google' =
    overrides?.authProvider ||
    (existingData?.authProvider === 'google' || existingData?.authProvider === 'phone'
      ? existingData.authProvider
      : providerId.includes('google')
      ? 'google'
      : 'email');

  const userProfile: UserProfile = {
    uid,
    name:
      overrides?.name?.trim() ||
      (typeof existingData?.name === 'string' && existingData.name.trim()) ||
      fbUser.displayName?.trim() ||
      'Hot & Spicy Guest',
    email:
      (typeof existingData?.email === 'string' && existingData.email.trim()) ||
      fbUser.email?.trim() ||
      '',
    phone:
      overrides?.phone?.trim() ||
      (typeof existingData?.phone === 'string' ? existingData.phone : '') ||
      fbUser.phoneNumber ||
      '',
    phoneVerified: Boolean(existingData?.phoneVerified),
    authProvider: inferredProvider,
    address:
      overrides?.address?.trim() ||
      (typeof existingData?.address === 'string' ? existingData.address : ''),
    is18Plus:
      typeof overrides?.is18Plus === 'boolean'
        ? overrides.is18Plus
        : typeof existingData?.is18Plus === 'boolean'
        ? existingData.is18Plus
        : true,
    dietaryPreference:
      overrides?.dietaryPreference ||
      (existingData?.dietaryPreference === 'veg' ||
      existingData?.dietaryPreference === 'non-veg' ||
      existingData?.dietaryPreference === 'all'
        ? existingData.dietaryPreference
        : undefined),
    loyaltyPoints: loyalty.availablePoints,
    earnedPoints: loyalty.earnedPoints,
    spentPoints: loyalty.spentPoints,
    loyaltyTier: calc.tierName,
    loyaltyUpdatedAt: nowIso,
    createdAt:
      (typeof existingData?.createdAt === 'string' && existingData.createdAt) || nowIso,
    lastLoginAt: nowIso,
  };

  return { user: userProfile, orders, bookings, loyalty, isNewProfile };
}

export async function createCustomerBookingInFirestore(
  uid: string,
  booking: ReservationRequest,
  activeVouchers: LoyaltyRewardVoucher[] = [],
  explicitReservationId?: string
): Promise<{ reservationId: string; createdAt: string; appliedVoucher?: LoyaltyRewardVoucher }> {
  if (isOrderingClosedAfterCutoff(DEFAULT_VENUE_SETTINGS)) {
    throw new Error(
      `Restaurant orders and 8-Ball Pool bookings are closed after ${getOrderingCutoffLabel(DEFAULT_VENUE_SETTINGS)} IST.`
    );
  }

  const reservationId =
    explicitReservationId && VALID_FIRESTORE_ID.test(explicitReservationId)
      ? explicitReservationId
      : `RES${Date.now().toString(36).toUpperCase()}`;
  const resolvedUid = uid && VALID_FIRESTORE_ID.test(uid) ? uid : 'guest';
  const createdAt = new Date().toISOString().slice(0, 50);

  let appliedVoucher: LoyaltyRewardVoucher | undefined;
  if (booking.voucherCode && resolvedUid !== 'guest') {
    appliedVoucher = activeVouchers.find(
      (v) =>
        v.code === booking.voucherCode &&
        v.status === 'active' &&
        (v.category === 'any' || v.category === booking.bookingType)
    );
    if (!appliedVoucher) {
      throw new Error('Selected reward voucher is invalid or already used.');
    }
  }

  const docData: Record<string, unknown> = {
    id: reservationId,
    userId: resolvedUid,
    name: (booking.name || 'Hot & Spicy Guest').trim().slice(0, 100),
    phone: (booking.phone || '').trim().slice(0, 20),
    address: (booking.address || '').trim().slice(0, 250),
    bookingType: booking.bookingType,
    ...(booking.bookingType === 'pool' && booking.poolDuration
      ? { poolDuration: booking.poolDuration }
      : {}),
    date: String(booking.date).slice(0, 20),
    timeSlot: String(booking.timeSlot).slice(0, 20),
    guests: Math.max(1, Math.min(30, Number(booking.guests) || 2)),
    specialRequests: (booking.specialRequests || '').trim().slice(0, 300),
    ...(appliedVoucher
      ? {
          voucherCode: appliedVoucher.code.slice(0, 40),
          discountAmount: appliedVoucher.discountAmount,
          rewardTitle: appliedVoucher.title.slice(0, 120),
        }
      : {}),
    status: 'Confirmed',
    is18Confirmed: true,
    createdAt,
  };

  try {
    await setDoc(doc(db, 'bookings', reservationId), docData);
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.CREATE, `bookings/${reservationId}`);
    }
    throw err;
  }

  return { reservationId, createdAt, appliedVoucher };
}

export async function createCustomerOrderInFirestore(
  uid: string,
  email: string,
  order: Omit<UserOrderRecord, 'id' | 'createdAt'>,
  explicitOrderId?: string
): Promise<{ orderId: string; createdAt: string; status: 'Pending' }> {
  if (isOrderingClosedAfterCutoff(DEFAULT_VENUE_SETTINGS)) {
    throw new Error(
      `Restaurant orders and 8-Ball Pool bookings are closed after ${getOrderingCutoffLabel(DEFAULT_VENUE_SETTINGS)} IST.`
    );
  }

  const orderId =
    explicitOrderId && VALID_FIRESTORE_ID.test(explicitOrderId)
      ? explicitOrderId
      : `ORD${Date.now().toString(36).toUpperCase()}`;
  const resolvedUid = uid && VALID_FIRESTORE_ID.test(uid) ? uid : 'guest';
  const createdAt = new Date().toISOString().slice(0, 50);
  const resolvedMode = normalizeDiningMode(order.diningMode);
  const safeAddress =
    String(order.address || '').trim() ||
    (resolvedMode === 'dine-in'
      ? 'Lounge Table'
      : resolvedMode === 'delivery'
      ? 'Delivery Address'
      : 'Takeaway Counter');
  const cleanEmail = String(email || '').trim().slice(0, 120);

  const docData: Record<string, unknown> = {
    id: orderId,
    userId: resolvedUid,
    ...(cleanEmail ? { customerEmail: cleanEmail } : {}),
    customerName: String(order.customerName || 'Hot & Spicy Guest').trim().slice(0, 100),
    phone: String(order.phone || '').trim().slice(0, 20),
    address: safeAddress.slice(0, 250),
    diningMode: resolvedMode,
    itemsSummary: String(order.itemsSummary || '').slice(0, 2000),
    subtotal: Math.max(0, Math.min(500000, Math.round(Number(order.subtotal) || 0))),
    status: 'Pending',
    is18Confirmed: true,
    createdAt,
    updatedAt: createdAt,
  };

  try {
    await setDoc(doc(db, 'orders', orderId), docData);
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
    }
    throw err;
  }

  return { orderId, createdAt, status: 'Pending' };
}

export async function redeemRewardInFirestore(
  uid: string,
  rewardId: string,
  orders: UserOrderRecord[],
  existingVouchers: LoyaltyRewardVoucher[]
): Promise<{ voucher: LoyaltyRewardVoucher; loyalty: LoyaltySummary }> {
  const reward = LOYALTY_REWARDS_CATALOG.find((r) => r.id === rewardId);
  if (!reward) {
    throw new Error('Selected loyalty reward was not found.');
  }

  const currentCalc = calculateLoyaltyFromOrders(orders, existingVouchers);
  if (currentCalc.availablePoints < reward.pointsCost) {
    throw new Error(
      `You need ${reward.pointsCost} pts to redeem ${reward.title} (currently ${currentCalc.availablePoints} pts).`
    );
  }

  const voucherId = `VCH${Date.now().toString(36).toUpperCase()}`;
  const code = `HS-${reward.category.toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
  const createdAt = new Date().toISOString().slice(0, 50);

  // Strict 9-key schema matching firestore.rules isValidLoyaltyVoucher()
  const firestoreVoucherDoc = {
    id: voucherId,
    userId: uid,
    rewardId: reward.id,
    title: reward.title.slice(0, 120),
    category: reward.category,
    code,
    discountAmount: reward.discountAmount,
    pointsCost: reward.pointsCost,
    createdAt,
  };

  try {
    await setDoc(doc(db, 'users', uid, 'vouchers', voucherId), firestoreVoucherDoc);
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/vouchers/${voucherId}`);
    }
    throw err;
  }

  const nextVoucher: LoyaltyRewardVoucher = {
    id: voucherId,
    userId: uid,
    code,
    rewardId: reward.id,
    title: reward.title,
    category: reward.category,
    discountAmount: reward.discountAmount,
    pointsCost: reward.pointsCost,
    status: 'active',
    redeemedAt: createdAt,
  };

  const nextVouchers = [nextVoucher, ...existingVouchers];
  const nextCalc = calculateLoyaltyFromOrders(orders, nextVouchers);
  const nextLoyalty: LoyaltySummary = {
    earnedPoints: nextCalc.earnedPoints,
    spentPoints: nextCalc.spentPoints,
    availablePoints: nextCalc.availablePoints,
    vouchers: nextVouchers,
  };

  return { voucher: nextVoucher, loyalty: nextLoyalty };
}
