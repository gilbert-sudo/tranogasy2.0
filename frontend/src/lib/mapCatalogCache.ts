import { DEFAULT_MARKET_SLUG } from '@/lib/markets';

export interface CompactMapPropertyItem {
  _id: string;
  t: string;
  d?: string;
  ty: 'rent' | 'sale';
  ht?: string;
  fl?: string | null;
  pr?: number | null;
  rn?: number | null;
  ep?: number | null;
  er?: number | null;
  pe?: boolean;
  rm?: number;
  lr?: number;
  ba?: number;
  to?: number;
  ar?: number;
  tp?: boolean;
  pn?: string;
  cl?: boolean;
  ca: number;
  ea: number;
  bc: [number, number, 0 | 1];
  mc: [number, number, 0 | 1];
  c?: {
    _id: string;
    f: string;
    cm: string;
    ds?: string;
    rg?: string;
  } | null;
  im: string[];
  ic?: number;
  f: string[];
  ow?: {
    _id: string;
    u: string;
    a?: string | null;
    r?: string;
  } | null;
  sr?: {
    u?: string | null;
    a?: string | null;
  } | null;
  sc: number;
}

export interface MapIndexPayload {
  schemaVersion: number;
  market: string;
  version: number;
  etag: string;
  generatedAt: number;
  freshnessPolicy: {
    rentDays: number;
    saleDays: number;
  };
  counts: {
    total: number;
    rent: number;
    sale: number;
  };
  items: CompactMapPropertyItem[];
}

export interface MapIndexDeltaResponse {
  mode: 'delta' | 'full';
  market: string;
  version: number;
  etag: string;
  generatedAt: number;
  counts: {
    total: number;
    rent: number;
    sale: number;
  };
  added?: CompactMapPropertyItem[];
  updated?: CompactMapPropertyItem[];
  removedIds?: string[];
  items?: CompactMapPropertyItem[];
}

export interface PersistedMapSnapshot {
  market: string;
  savedAt: number;
  payload: MapIndexPayload;
}

const IDB_NAME = 'tranogasy_map_catalog_v1';
const IDB_STORE = 'snapshots';
const LS_PREFIX = 'tg_map_snapshot_v1_';
const MAX_PERSISTED_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours max stale offline retention

const memorySnapshots = new Map<string, PersistedMapSnapshot>();

/**
 * Expands a compact wire-format property item into the standard frontend property shape
 * consumed by Map, Preview Carousel, PropertyCard, Filter Studio, and Feed.
 * Marks `_slim: true` so opening PropertyDetailsModal paints immediately and lazy-fetches full details.
 */
export function hydrateCompactMapProperty(item: CompactMapPropertyItem): Record<string, any> {
  const featuresObj: Record<string, boolean> = {};
  if (Array.isArray(item.f)) {
    for (let i = 0; i < item.f.length; i++) {
      featuresObj[item.f[i]] = true;
    }
  }

  const baseCoords = {
    lat: item.bc[0],
    lng: item.bc[1],
    isApproximate: item.bc[2] === 1,
  };
  const mapCoords = {
    lat: item.mc[0],
    lng: item.mc[1],
    isApproximate: item.mc[2] === 1,
  };

  const createdIso = new Date(item.ca).toISOString();
  const expiresIso = new Date(item.ea).toISOString();

  return {
    _id: item._id,
    _slim: true,
    _hasPreDispersedCoords: true,
    _baseCoords: baseCoords,
    _mapCoords: mapCoords,
    _score: item.sc,
    _createdAtMs: item.ca,
    _expiresAtMs: item.ea,
    title: item.t,
    description: item.d || '',
    type: item.ty,
    houseType: item.ht || 'maison',
    floor: item.fl ?? null,
    price: item.pr ?? null,
    rent: item.rn ?? null,
    estimatedPrice: item.ep ?? null,
    estimatedRent: item.er ?? null,
    isPriceEstimated: Boolean(item.pe),
    rooms: item.rm || 0,
    livingRoom: item.lr || 0,
    bathrooms: item.ba || 0,
    toilet: item.to || 0,
    area: item.ar || 0,
    topProperty: Boolean(item.tp),
    propertyNumber: item.pn || '',
    contactLocked: Boolean(item.cl),
    created_at: createdIso,
    expiresAt: expiresIso,
    coords: baseCoords.isApproximate ? undefined : { lat: baseCoords.lat, lng: baseCoords.lng },
    city: item.c
      ? {
          _id: item.c._id,
          fokontany: item.c.f,
          commune: item.c.cm,
          district: item.c.ds || '',
          region: item.c.rg || '',
          coords: { lat: baseCoords.lat, lng: baseCoords.lng },
        }
      : null,
    images: Array.isArray(item.im) ? item.im : [],
    imageCount: item.ic || (Array.isArray(item.im) ? item.im.length : 0),
    features: featuresObj,
    owner: item.ow
      ? {
          _id: item.ow._id,
          username: item.ow.u,
          avatar: item.ow.a || null,
          ...(item.ow.r ? { role: item.ow.r } : {}),
        }
      : null,
    ...(item.sr
      ? {
          sources: {
            username: item.sr.u || null,
            avatar: item.sr.a || null,
          },
        }
      : {}),
  };
}

export function hydrateCompactCatalog(items: CompactMapPropertyItem[]): Record<string, any>[] {
  const nowMs = Date.now();
  const hydrated: Record<string, any>[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || !item._id) continue;
    // Drop anything that has expired while sitting in local cache
    if (typeof item.ea === 'number' && item.ea > 0 && item.ea <= nowMs) {
      continue;
    }
    hydrated.push(hydrateCompactMapProperty(item));
  }
  return hydrated;
}

export function applyMapIndexDelta(
  currentPayload: MapIndexPayload,
  delta: MapIndexDeltaResponse,
): MapIndexPayload {
  if (delta.mode === 'full' && Array.isArray(delta.items)) {
    return {
      schemaVersion: currentPayload.schemaVersion || 1,
      market: delta.market,
      version: delta.version,
      etag: delta.etag,
      generatedAt: delta.generatedAt,
      freshnessPolicy: currentPayload.freshnessPolicy,
      counts: delta.counts,
      items: delta.items,
    };
  }

  const nowMs = Date.now();
  const removed = new Set(delta.removedIds || []);
  const byId = new Map<string, CompactMapPropertyItem>();

  for (let i = 0; i < currentPayload.items.length; i++) {
    const item = currentPayload.items[i];
    if (!item?._id || removed.has(item._id)) continue;
    if (item.ea > 0 && item.ea <= nowMs) continue;
    byId.set(item._id, item);
  }

  for (const item of delta.updated || []) {
    if (item?._id && !removed.has(item._id)) {
      byId.set(item._id, item);
    }
  }
  for (const item of delta.added || []) {
    if (item?._id && !removed.has(item._id)) {
      byId.set(item._id, item);
    }
  }

  const nextItems = Array.from(byId.values()).sort((a, b) => b.ca - a.ca);

  return {
    ...currentPayload,
    market: delta.market,
    version: delta.version,
    etag: delta.etag,
    generatedAt: delta.generatedAt,
    counts: delta.counts,
    items: nextItems,
  };
}

function openSnapshotDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(IDB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'market' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function getMemoryMapSnapshot(
  market: string = DEFAULT_MARKET_SLUG,
): PersistedMapSnapshot | null {
  const entry = memorySnapshots.get(market);
  if (!entry) return null;
  if (Date.now() - entry.savedAt > MAX_PERSISTED_AGE_MS) {
    memorySnapshots.delete(market);
    return null;
  }
  return entry;
}

export async function readPersistedMapSnapshot(
  market: string = DEFAULT_MARKET_SLUG,
): Promise<PersistedMapSnapshot | null> {
  const mem = getMemoryMapSnapshot(market);
  if (mem) return mem;
  if (typeof window === 'undefined') return null;

  // 1. Try IndexedDB (handles large snapshots cleanly without blocking main thread)
  const db = await openSnapshotDb();
  if (db) {
    const idbEntry = await new Promise<PersistedMapSnapshot | null>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.get(market);
        req.onsuccess = () => resolve((req.result as PersistedMapSnapshot) || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    if (
      idbEntry?.payload?.items &&
      Array.isArray(idbEntry.payload.items) &&
      Date.now() - idbEntry.savedAt <= MAX_PERSISTED_AGE_MS
    ) {
      memorySnapshots.set(market, idbEntry);
      return idbEntry;
    }
  }

  // 2. Fallback to localStorage
  try {
    const raw = window.localStorage.getItem(`${LS_PREFIX}${market}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedMapSnapshot;
    if (
      parsed?.payload?.items &&
      Array.isArray(parsed.payload.items) &&
      Date.now() - parsed.savedAt <= MAX_PERSISTED_AGE_MS
    ) {
      memorySnapshots.set(market, parsed);
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }

  return null;
}

export async function writePersistedMapSnapshot(
  payload: MapIndexPayload,
): Promise<PersistedMapSnapshot> {
  const market = payload.market || DEFAULT_MARKET_SLUG;
  const record: PersistedMapSnapshot = {
    market,
    savedAt: Date.now(),
    payload,
  };
  memorySnapshots.set(market, record);

  if (typeof window === 'undefined') return record;

  // 1. Persist to IndexedDB
  const db = await openSnapshotDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    return record;
  }

  // 2. Fallback to localStorage if IndexedDB is unavailable
  try {
    window.localStorage.setItem(`${LS_PREFIX}${market}`, JSON.stringify(record));
  } catch {
    // Ignore quota errors
  }

  return record;
}
