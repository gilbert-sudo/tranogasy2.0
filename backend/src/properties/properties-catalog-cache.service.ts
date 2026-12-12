import * as crypto from 'crypto';
import * as zlib from 'zlib';
import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { City, CityDocument } from '../cities/schemas/city.schema';
import {
  DEFAULT_MARKET_SLUG,
  MARKET_BY_SLUG,
  getEnabledMarketSlugs,
  resolveActiveMarketSlug,
  resolveMarketSlugForCity,
} from '../common/markets.config';
import {
  INACTIVE_PROPERTY_STATUSES,
  MS_PER_DAY,
  RENT_FRESHNESS_DAYS,
  SALE_FRESHNESS_DAYS,
  buildPublicActivePropertyConditions,
  computePropertyExpiresAt,
  getEffectiveExpiresAt,
} from '../common/property-freshness.util';
import { redactContactsFromText } from '../common/property-sanitizer.util';
import { Property, PropertyDocument } from './schemas/property.schema';

export interface CompactMapPropertyItem {
  _id: string;
  /** Redacted title */
  t: string;
  /** Short redacted description snippet (<= 160 chars) */
  d?: string;
  /** Offer type */
  ty: 'rent' | 'sale';
  /** Normalized house type */
  ht?: string;
  /** Floor label */
  fl?: string | null;
  /** Explicit sale price */
  pr?: number | null;
  /** Explicit monthly rent */
  rn?: number | null;
  /** Estimated sale price */
  ep?: number | null;
  /** Estimated monthly rent */
  er?: number | null;
  /** Whether price is AI/system estimated */
  pe?: boolean;
  /** Bedrooms / rooms */
  rm?: number;
  /** Living rooms */
  lr?: number;
  /** Bathrooms */
  ba?: number;
  /** Toilets */
  to?: number;
  /** Explicit area in m2 */
  ar?: number;
  /** Featured flag */
  tp?: boolean;
  /** Property reference number */
  pn?: string;
  /** Public contact lock state (always locked for contactAccessLocked properties in public snapshot) */
  cl?: boolean;
  /** Creation timestamp (epoch ms) */
  ca: number;
  /** Expiration timestamp (epoch ms) */
  ea: number;
  /** True un-dispersed coordinates: [lat, lng, isApproximate(0|1)] */
  bc: [number, number, 0 | 1];
  /** Pre-dispersed map pin coordinates: [lat, lng, isApproximate(0|1)] */
  mc: [number, number, 0 | 1];
  /** Minimal city info */
  c?: {
    _id: string;
    f: string;
    cm: string;
    ds?: string;
    rg?: string;
  } | null;
  /** Up to 3 thumbnail URLs for preview carousel & bento card */
  im: string[];
  /** Total photo count */
  ic?: number;
  /** Only truthy feature keys (instead of 37 boolean key-values) */
  f: string[];
  /** Minimal owner identity */
  ow?: {
    _id: string;
    u: string;
    a?: string | null;
    r?: string;
  } | null;
  /** Legacy admin source fallback (only when owner.role === 'admin') */
  sr?: {
    u?: string | null;
    a?: string | null;
  } | null;
  /** Relevance/quality score (0..100) */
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

interface TrackedCatalogEntry {
  item: CompactMapPropertyItem;
  itemHash: string;
  changedAtMs: number;
}

export interface CachedMarketSnapshot {
  market: string;
  payload: MapIndexPayload;
  rawBuffer: Buffer;
  gzipBuffer: Buffer;
  brotliBuffer: Buffer;
  etag: string;
  version: number;
  generatedAt: number;
  byId: Map<string, TrackedCatalogEntry>;
  removedLog: Array<{ id: string; removedAtMs: number }>;
  bootedAtMs: number;
}

const SNAPSHOT_SCHEMA_VERSION = 1;
const DEG_TO_RAD = Math.PI / 180;
const EARTH_RADIUS_M = 6371000;
const METERS_PER_DEG_LAT = 111320;
const GOLDEN_ANGLE_RAD = 2.399963229728653;
const COLOCATION_GROUP_RADIUS_M = 35;
const SPIRAL_STEP_METERS = 44;
const PERIODIC_REFRESH_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const CITY_STATS_REFRESH_INTERVAL_MS = 60 * 60 * 1000; // 1 hour
const DELTA_HISTORY_RETENTION_MS = 6 * 60 * 60 * 1000; // 6 hours
const DEBOUNCE_INVALIDATION_MS = 1500;
const MAX_SNAPSHOT_ITEMS = 6000;

function fastDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLng = (lng2 - lng1) * DEG_TO_RAD;
  const a =
    Math.sin(dLat * 0.5) * Math.sin(dLat * 0.5) +
    Math.cos(lat1 * DEG_TO_RAD) *
      Math.cos(lat2 * DEG_TO_RAD) *
      Math.sin(dLng * 0.5) *
      Math.sin(dLng * 0.5);
  return Math.round(
    EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)),
  );
}

function deterministicHash(str: string, seed = 0): number {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

function isValidCoordPair(coords: unknown): coords is { lat: number; lng: number } {
  if (!coords || typeof coords !== 'object') return false;
  const { lat, lng } = coords as { lat?: unknown; lng?: unknown };
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (lat !== 0 || lng !== 0)
  );
}

function roundCoord(n: number): number {
  return Math.round(n * 1_000_000) / 1_000_000;
}

function extractBaseCoord(
  doc: any,
  marketSlug: string,
): { lat: number; lng: number; isApproximate: boolean } {
  if (isValidCoordPair(doc?.coords)) {
    return { lat: doc.coords.lat, lng: doc.coords.lng, isApproximate: false };
  }
  if (isValidCoordPair(doc?.city?.coords)) {
    return {
      lat: doc.city.coords.lat,
      lng: doc.city.coords.lng,
      isApproximate: true,
    };
  }
  const fallback =
    MARKET_BY_SLUG[marketSlug]?.center || MARKET_BY_SLUG[DEFAULT_MARKET_SLUG].center;
  return { lat: fallback.lat, lng: fallback.lng, isApproximate: true };
}

/**
 * Deterministic O(N) spatial-grid anchor grouping + Vogel golden-angle phyllotaxis dispersion.
 * Matches frontend `buildDispersedMapCoordsLookup` so markers never overlap and never jump across rebuilds.
 */
function buildDispersedCoordsLookup(
  docs: any[],
  marketSlug: string,
): {
  baseById: Map<string, [number, number, 0 | 1]>;
  mapById: Map<string, [number, number, 0 | 1]>;
} {
  const baseById = new Map<string, [number, number, 0 | 1]>();
  const mapById = new Map<string, [number, number, 0 | 1]>();
  if (!docs.length) return { baseById, mapById };

  interface Entry {
    id: string;
    lat: number;
    lng: number;
    approx: 0 | 1;
  }

  const entries: Entry[] = [];
  for (let i = 0; i < docs.length; i++) {
    const doc = docs[i];
    if (!doc) continue;
    const id = String(doc._id);
    const base = extractBaseCoord(doc, marketSlug);
    const approx: 0 | 1 = base.isApproximate ? 1 : 0;
    const pair: [number, number, 0 | 1] = [
      roundCoord(base.lat),
      roundCoord(base.lng),
      approx,
    ];
    baseById.set(id, pair);
    entries.push({ id, lat: base.lat, lng: base.lng, approx });
  }

  entries.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  interface AnchorGroup {
    anchorLat: number;
    anchorLng: number;
    sumLat: number;
    sumLng: number;
    members: Entry[];
  }

  const cellDeg = COLOCATION_GROUP_RADIUS_M / METERS_PER_DEG_LAT;
  const grid = new Map<string, AnchorGroup[]>();
  const groups: AnchorGroup[] = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const cellX = Math.floor(entry.lng / cellDeg);
    const cellY = Math.floor(entry.lat / cellDeg);

    let bestGroup: AnchorGroup | null = null;
    let bestDist = COLOCATION_GROUP_RADIUS_M;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = grid.get(`${cellX + dx}:${cellY + dy}`);
        if (!bucket) continue;
        for (let j = 0; j < bucket.length; j++) {
          const cand = bucket[j];
          const d = fastDistanceMeters(
            entry.lat,
            entry.lng,
            cand.anchorLat,
            cand.anchorLng,
          );
          if (d <= bestDist) {
            bestDist = d;
            bestGroup = cand;
          }
        }
      }
    }

    if (bestGroup) {
      bestGroup.members.push(entry);
      bestGroup.sumLat += entry.lat;
      bestGroup.sumLng += entry.lng;
    } else {
      const newGroup: AnchorGroup = {
        anchorLat: entry.lat,
        anchorLng: entry.lng,
        sumLat: entry.lat,
        sumLng: entry.lng,
        members: [entry],
      };
      groups.push(newGroup);
      const key = `${cellX}:${cellY}`;
      const existing = grid.get(key);
      if (existing) existing.push(newGroup);
      else grid.set(key, [newGroup]);
    }
  }

  for (let g = 0; g < groups.length; g++) {
    const group = groups[g];
    const count = group.members.length;

    if (count === 1) {
      const solo = group.members[0];
      mapById.set(solo.id, [
        roundCoord(solo.lat),
        roundCoord(solo.lng),
        solo.approx,
      ]);
      continue;
    }

    const centerLat = group.sumLat / count;
    const centerLng = group.sumLng / count;
    const cosLat = Math.max(0.2, Math.cos(centerLat * DEG_TO_RAD));
    const groupPhase =
      deterministicHash(`${centerLat.toFixed(4)}:${centerLng.toFixed(4)}`, 7) *
      Math.PI *
      2;

    for (let k = 0; k < count; k++) {
      const member = group.members[k];
      let radiusMeters: number;
      let angle: number;

      if (count === 2) {
        radiusMeters = 36;
        angle = groupPhase + (k === 0 ? 0 : Math.PI);
      } else {
        radiusMeters = SPIRAL_STEP_METERS * Math.sqrt(k + 0.6);
        angle = groupPhase + k * GOLDEN_ANGLE_RAD;
      }

      const dLat = (radiusMeters * Math.sin(angle)) / METERS_PER_DEG_LAT;
      const dLng =
        (radiusMeters * Math.cos(angle)) / (METERS_PER_DEG_LAT * cosLat);

      mapById.set(member.id, [
        roundCoord(centerLat + dLat),
        roundCoord(centerLng + dLng),
        1,
      ]);
    }
  }

  return { baseById, mapById };
}

function buildCompactSnippet(
  rawDescription: unknown,
  shouldRedact: boolean,
  maxLen = 165,
): string | undefined {
  if (typeof rawDescription !== 'string') return undefined;
  const trimmed = rawDescription.trim();
  if (!trimmed) return undefined;
  const safe = shouldRedact ? redactContactsFromText(trimmed) : trimmed;
  const collapsed = safe.replace(/\s+/g, ' ').trim();
  if (!collapsed) return undefined;
  if (collapsed.length <= maxLen) return collapsed;
  return `${collapsed.slice(0, maxLen - 1).trimEnd()}…`;
}

function computeRelevanceScore(doc: any, activeFeaturesCount: number): number {
  let score = 0;
  if (doc.topProperty) score += 20;
  if (doc.title && doc.description) score += 15;
  if (Number(doc.area) > 0) score += 8;
  if (doc.coords?.lat && doc.coords?.lng) score += 10;
  const imgCount = Array.isArray(doc.images) ? doc.images.length : 0;
  score += Math.min(imgCount * 3, 24);
  score += Math.min(activeFeaturesCount * 2, 23);
  return Math.min(100, score);
}

@Injectable()
export class PropertiesCatalogCacheService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(PropertiesCatalogCacheService.name);

  private readonly snapshots = new Map<string, CachedMarketSnapshot>();
  private readonly inFlightRebuilds = new Map<string, Promise<CachedMarketSnapshot>>();
  private readonly debounceTimers = new Map<string, NodeJS.Timeout>();

  private cityIdToMarket = new Map<string, string>();
  private marketToCityIds = new Map<string, Types.ObjectId[]>();
  private cityIndexLoaded = false;
  private cityIndexPromise: Promise<void> | null = null;
  private backfillCompleted = false;
  private bootstrapPromise: Promise<void> | null = null;

  private periodicTimer: NodeJS.Timeout | null = null;
  private lastCityStatsRefreshMs = 0;

  constructor(
    @InjectModel(Property.name) private propertyModel: Model<PropertyDocument>,
    @InjectModel(City.name) private cityModel: Model<CityDocument>,
  ) {}

  onApplicationBootstrap(): void {
    // Defer warm-up until AFTER HTTP listener binds port 3001 so startup is never blocked
    const startTimer = setTimeout(() => {
      this.bootstrapPromise = this.bootstrap().catch((err) => {
        this.logger.error(
          `Catalog cache bootstrap failed: ${err?.message || err}`,
        );
      });
    }, 50);
    startTimer.unref?.();

    this.periodicTimer = setInterval(() => {
      this.runPeriodicMaintenance().catch((err) => {
        this.logger.warn(
          `Periodic catalog maintenance failed: ${err?.message || err}`,
        );
      });
    }, PERIODIC_REFRESH_INTERVAL_MS);
    this.periodicTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.periodicTimer) {
      clearInterval(this.periodicTimer);
      this.periodicTimer = null;
    }
    for (const timer of this.debounceTimers.values()) {
      clearTimeout(timer);
    }
    this.debounceTimers.clear();
  }

  public isBackfillCompleted(): boolean {
    return this.backfillCompleted;
  }

  public getMarketCityIds(marketSlug: string): Types.ObjectId[] {
    const resolved = resolveActiveMarketSlug(marketSlug);
    return this.marketToCityIds.get(resolved) || [];
  }

  public resolveMarketForCityId(cityId?: string | Types.ObjectId | null): string | null {
    if (!cityId) return null;
    return this.cityIdToMarket.get(String(cityId)) || null;
  }

  public async ensureCityIndexLoaded(): Promise<void> {
    if (this.cityIndexLoaded) return;
    if (!this.cityIndexPromise) {
      this.cityIndexPromise = this.loadCityMarketMapping().finally(() => {
        this.cityIndexPromise = null;
      });
    }
    await this.cityIndexPromise;
  }

  /**
   * Schedules a debounced rebuild of the in-RAM snapshot(s) after a write/delete/claim event.
   */
  public scheduleRefresh(marketSlug?: string | null): void {
    const targets = marketSlug
      ? [resolveActiveMarketSlug(marketSlug)]
      : getEnabledMarketSlugs();

    for (const slug of targets) {
      const existingTimer = this.debounceTimers.get(slug);
      if (existingTimer) {
        clearTimeout(existingTimer);
      }
      const timer = setTimeout(() => {
        this.debounceTimers.delete(slug);
        this.rebuildMarketSnapshot(slug).catch((err) => {
          this.logger.warn(
            `Scheduled snapshot rebuild failed for ${slug}: ${err?.message || err}`,
          );
        });
      }, DEBOUNCE_INVALIDATION_MS);
      timer.unref?.();
      this.debounceTimers.set(slug, timer);
    }
  }

  /**
   * Returns the hot pre-compressed in-RAM snapshot for an enabled market.
   * Zero DB queries on cache hit (<1ms). Never waits on slow background backfills.
   */
  public async getMarketSnapshot(
    requestedMarket?: string | null,
  ): Promise<CachedMarketSnapshot> {
    const marketSlug = resolveActiveMarketSlug(requestedMarket);
    const cached = this.snapshots.get(marketSlug);
    if (cached) {
      return cached;
    }

    return this.rebuildMarketSnapshot(marketSlug);
  }

  /**
   * Returns incremental delta changes since `sinceVersionMs` when available,
   * or falls back cleanly to a full payload when client is too far behind or server restarted.
   */
  public async getMarketDelta(
    requestedMarket?: string | null,
    sinceMs?: number | null,
  ): Promise<MapIndexDeltaResponse> {
    const snapshot = await this.getMarketSnapshot(requestedMarket);
    const parsedSince =
      typeof sinceMs === 'number' && Number.isFinite(sinceMs) && sinceMs > 0
        ? sinceMs
        : 0;

    // If client has no valid `since`, predates server boot, or is older than delta retention window -> full sync
    if (
      parsedSince <= 0 ||
      parsedSince < snapshot.bootedAtMs ||
      Date.now() - parsedSince > DELTA_HISTORY_RETENTION_MS
    ) {
      return {
        mode: 'full',
        market: snapshot.market,
        version: snapshot.version,
        etag: snapshot.etag,
        generatedAt: snapshot.generatedAt,
        counts: snapshot.payload.counts,
        items: snapshot.payload.items,
      };
    }

    // Nothing changed since `since`
    if (parsedSince >= snapshot.version) {
      return {
        mode: 'delta',
        market: snapshot.market,
        version: snapshot.version,
        etag: snapshot.etag,
        generatedAt: snapshot.generatedAt,
        counts: snapshot.payload.counts,
        added: [],
        updated: [],
        removedIds: [],
      };
    }

    const added: CompactMapPropertyItem[] = [];
    const updated: CompactMapPropertyItem[] = [];
    for (const entry of snapshot.byId.values()) {
      if (entry.changedAtMs > parsedSince) {
        if (entry.item.ca > parsedSince) {
          added.push(entry.item);
        } else {
          updated.push(entry.item);
        }
      }
    }

    const removedIdSet = new Set<string>();
    for (const rem of snapshot.removedLog) {
      if (rem.removedAtMs > parsedSince && !snapshot.byId.has(rem.id)) {
        removedIdSet.add(rem.id);
      }
    }

    return {
      mode: 'delta',
      market: snapshot.market,
      version: snapshot.version,
      etag: snapshot.etag,
      generatedAt: snapshot.generatedAt,
      counts: snapshot.payload.counts,
      added,
      updated,
      removedIds: Array.from(removedIdSet),
    };
  }

  private async bootstrap(): Promise<void> {
    const startMs = Date.now();
    await this.ensureCityIndexLoaded();

    // 1. Warm the hot RAM snapshots IMMEDIATELY (do not wait on backfill)
    const enabledMarkets = getEnabledMarketSlugs();
    await Promise.all(
      enabledMarkets.map((slug) => this.rebuildMarketSnapshot(slug)),
    );

    this.logger.log(
      `Map catalog cache warmed for [${enabledMarkets.join(', ')}] in ${Date.now() - startMs}ms`,
    );

    // 2. Run ultra-fast server-side MongoDB updateMany backfill in background
    this.backfillCitiesAndProperties()
      .then(() => this.refreshCityStatsFromFreshProperties())
      .catch((err) => {
        this.logger.warn(
          `Background backfill / city stats refresh skipped: ${err?.message || err}`,
        );
      });
  }

  /**
   * Loads ONLY the cities belonging to enabled markets (~920 docs for Grand Antananarivo
   * instead of all 17,485 national fokontany -> 19x faster startup over remote MongoDB Atlas).
   */
  private async loadCityMarketMapping(): Promise<void> {
    const enabledMarkets = getEnabledMarketSlugs();
    const orMarketClauses: Record<string, any>[] = [];

    for (const slug of enabledMarkets) {
      const cfg = MARKET_BY_SLUG[slug];
      if (!cfg) continue;
      const districtRegexes = cfg.matchRules.districts.map(
        (d) => new RegExp(`^${d.replace(/\s+/g, '[\\s\\-]+')}`, 'i'),
      );
      const regionRegexes = cfg.matchRules.regions.map(
        (r) => new RegExp(`^${r.replace(/\s+/g, '[\\s\\-]+')}$`, 'i'),
      );
      orMarketClauses.push({ market: slug });
      if (districtRegexes.length > 0) {
        orMarketClauses.push({
          ...(regionRegexes.length > 0 ? { region: { $in: regionRegexes } } : {}),
          district: { $in: districtRegexes },
        });
      }
    }

    const cities: any[] = await this.cityModel
      .find(
        orMarketClauses.length > 0 ? { $or: orMarketClauses } : {},
        { _id: 1, province: 1, region: 1, district: 1, commune: 1, market: 1 },
      )
      .lean();

    const nextCityToMarket = new Map<string, string>();
    const nextMarketToCityIds = new Map<string, Types.ObjectId[]>();

    for (const city of cities) {
      const marketSlug = resolveMarketSlugForCity(city);
      if (!marketSlug || marketSlug === 'other') continue;
      const idStr = String(city._id);
      nextCityToMarket.set(idStr, marketSlug);

      const list = nextMarketToCityIds.get(marketSlug);
      const oid =
        city._id instanceof Types.ObjectId
          ? city._id
          : new Types.ObjectId(idStr);
      if (list) list.push(oid);
      else nextMarketToCityIds.set(marketSlug, [oid]);
    }

    this.cityIdToMarket = nextCityToMarket;
    this.marketToCityIds = nextMarketToCityIds;
    this.cityIndexLoaded = true;
  }

  /**
   * Server-side MongoDB `updateMany` backfill (3 atomic DB commands total — zero round-trip doc loops!).
   */
  private async backfillCitiesAndProperties(): Promise<void> {
    const startMs = Date.now();
    const enabledMarkets = getEnabledMarketSlugs();

    for (const slug of enabledMarkets) {
      const cityIds = this.marketToCityIds.get(slug) || [];
      if (cityIds.length === 0) continue;

      await this.cityModel.updateMany(
        { _id: { $in: cityIds }, market: { $ne: slug } },
        { $set: { market: slug } },
      );

      const propRes = await this.propertyModel.updateMany(
        { city: { $in: cityIds }, market: { $ne: slug } },
        { $set: { market: slug } },
      );
      if (propRes?.modifiedCount > 0) {
        this.logger.log(
          `Backfilled market="${slug}" on ${propRes.modifiedCount} Property documents`,
        );
      }
    }

    // Server-side aggregation-pipeline updateMany computes expiresAt directly inside MongoDB
    const expRes = await this.propertyModel.updateMany(
      { $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }] },
      [
        {
          $set: {
            expiresAt: {
              $add: [
                { $ifNull: ['$created_at', '$$NOW'] },
                {
                  $cond: [
                    { $eq: ['$type', 'sale'] },
                    SALE_FRESHNESS_DAYS * MS_PER_DAY,
                    RENT_FRESHNESS_DAYS * MS_PER_DAY,
                  ],
                },
              ],
            },
          },
        },
      ] as any,
    );

    if (expRes?.modifiedCount > 0) {
      this.logger.log(
        `Backfilled expiresAt on ${expRes.modifiedCount} Property documents in ${Date.now() - startMs}ms`,
      );
    }

    this.backfillCompleted = true;
  }

  public async rebuildMarketSnapshot(
    requestedMarket?: string | null,
  ): Promise<CachedMarketSnapshot> {
    const marketSlug = resolveActiveMarketSlug(requestedMarket);
    const existingFlight = this.inFlightRebuilds.get(marketSlug);
    if (existingFlight) {
      return existingFlight;
    }

    const rebuildPromise = this.executeMarketSnapshotBuild(marketSlug).finally(
      () => {
        this.inFlightRebuilds.delete(marketSlug);
      },
    );
    this.inFlightRebuilds.set(marketSlug, rebuildPromise);
    return rebuildPromise;
  }

  private async executeMarketSnapshotBuild(
    marketSlug: string,
  ): Promise<CachedMarketSnapshot> {
    await this.ensureCityIndexLoaded();

    const startMs = Date.now();
    const now = new Date();
    const nowMs = now.getTime();
    const fallbackCityIds = this.marketToCityIds.get(marketSlug) || [];

    const activeConditions = buildPublicActivePropertyConditions({
      now,
      market: marketSlug,
      useIndexedFieldsOnly: this.backfillCompleted,
      fallbackMarketCityIds: fallbackCityIds,
    });

    const docs: any[] = await this.propertyModel
      .find(
        { $and: activeConditions },
        {
          _id: 1,
          title: 1,
          description: 1,
          type: 1,
          houseType: 1,
          floor: 1,
          price: 1,
          rent: 1,
          isPriceEstimated: 1,
          estimatedPrice: 1,
          estimatedRent: 1,
          rooms: 1,
          livingRoom: 1,
          bathrooms: 1,
          toilet: 1,
          area: 1,
          topProperty: 1,
          propertyNumber: 1,
          contactAccessLocked: 1,
          coords: 1,
          city: 1,
          features: 1,
          images: 1,
          owner: 1,
          sources: 1,
          qualityScore: 1,
          created_at: 1,
          expiresAt: 1,
        },
      )
      .populate('city', '_id fokontany commune district region coords')
      .populate('features')
      .populate('owner', '_id username avatar role')
      .sort({ created_at: -1 })
      .limit(MAX_SNAPSHOT_ITEMS)
      .lean();

    const { baseById, mapById } = buildDispersedCoordsLookup(docs, marketSlug);

    let rentCount = 0;
    let saleCount = 0;
    const items: CompactMapPropertyItem[] = [];

    for (let i = 0; i < docs.length; i++) {
      const doc = docs[i];
      if (!doc || !doc._id) continue;

      const idStr = String(doc._id);
      const offerType: 'rent' | 'sale' = doc.type === 'sale' ? 'sale' : 'rent';
      if (offerType === 'sale') saleCount++;
      else rentCount++;

      const shouldRedact = Boolean(doc.contactAccessLocked);
      const rawTitle = typeof doc.title === 'string' ? doc.title.trim() : 'Propriété';
      const safeTitle = shouldRedact ? redactContactsFromText(rawTitle) : rawTitle;
      const snippet = buildCompactSnippet(doc.description, shouldRedact);

      // Extract up to 3 image URLs while preserving total image count for "+N" badge
      const rawImages = Array.isArray(doc.images) ? doc.images : [];
      const extractedImages: string[] = [];
      let totalValidImages = 0;
      for (let imgIdx = 0; imgIdx < rawImages.length; imgIdx++) {
        const img = rawImages[imgIdx];
        const src =
          typeof img === 'string'
            ? img
            : img && typeof img === 'object' && typeof img.src === 'string'
              ? img.src
              : '';
        if (src) {
          totalValidImages++;
          if (extractedImages.length < 3) {
            extractedImages.push(src);
          }
        }
      }

      // Extract ONLY truthy feature keys (cuts feature JSON size by ~95%)
      const activeFeatureKeys: string[] = [];
      if (doc.features && typeof doc.features === 'object') {
        for (const [k, v] of Object.entries(doc.features)) {
          if (k !== '_id' && k !== '__v' && Boolean(v)) {
            activeFeatureKeys.push(k);
          }
        }
      }

      const createdAtMs = doc.created_at
        ? new Date(doc.created_at).getTime() || nowMs
        : nowMs;
      const effectiveExp = getEffectiveExpiresAt(doc);
      const expiresAtMs = effectiveExp
        ? effectiveExp.getTime()
        : computePropertyExpiresAt(offerType, createdAtMs).getTime();

      const baseCoords = baseById.get(idStr) || [
        MARKET_BY_SLUG[DEFAULT_MARKET_SLUG].center.lat,
        MARKET_BY_SLUG[DEFAULT_MARKET_SLUG].center.lng,
        1,
      ];
      const dispersedCoords = mapById.get(idStr) || baseCoords;

      const cityObj =
        doc.city && typeof doc.city === 'object' && doc.city._id
          ? {
              _id: String(doc.city._id),
              f: String(doc.city.fokontany || ''),
              cm: String(doc.city.commune || ''),
              ...(doc.city.district ? { ds: String(doc.city.district) } : {}),
              ...(doc.city.region ? { rg: String(doc.city.region) } : {}),
            }
          : null;

      const ownerObj =
        doc.owner && typeof doc.owner === 'object' && doc.owner._id
          ? {
              _id: String(doc.owner._id),
              u: String(doc.owner.username || 'Membre TranoGasy'),
              ...(doc.owner.avatar ? { a: String(doc.owner.avatar) } : {}),
              ...(doc.owner.role === 'admin' ? { r: 'admin' } : {}),
            }
          : null;

      const legacySources =
        ownerObj?.r === 'admin' && doc.sources?.username
          ? {
              u: String(doc.sources.username),
              ...(doc.sources.avatar ? { a: String(doc.sources.avatar) } : {}),
            }
          : null;

      const item: CompactMapPropertyItem = {
        _id: idStr,
        t: safeTitle,
        ...(snippet ? { d: snippet } : {}),
        ty: offerType,
        ...(doc.houseType ? { ht: String(doc.houseType) } : {}),
        ...(doc.floor ? { fl: String(doc.floor) } : {}),
        ...(offerType === 'sale' && Number(doc.price) > 0
          ? { pr: Number(doc.price) }
          : {}),
        ...(offerType === 'rent' && Number(doc.rent) > 0
          ? { rn: Number(doc.rent) }
          : {}),
        ...(offerType === 'sale' && Number(doc.estimatedPrice) > 0
          ? { ep: Number(doc.estimatedPrice) }
          : {}),
        ...(offerType === 'rent' && Number(doc.estimatedRent) > 0
          ? { er: Number(doc.estimatedRent) }
          : {}),
        ...(doc.isPriceEstimated ? { pe: true } : {}),
        ...(Number(doc.rooms) > 0 ? { rm: Number(doc.rooms) } : {}),
        ...(Number(doc.livingRoom) > 0 ? { lr: Number(doc.livingRoom) } : {}),
        ...(Number(doc.bathrooms) > 0 ? { ba: Number(doc.bathrooms) } : {}),
        ...(Number(doc.toilet) > 0 ? { to: Number(doc.toilet) } : {}),
        ...(Number(doc.area) > 0 ? { ar: Number(doc.area) } : {}),
        ...(doc.topProperty ? { tp: true } : {}),
        ...(doc.propertyNumber ? { pn: String(doc.propertyNumber) } : {}),
        ...(shouldRedact ? { cl: true } : {}),
        ca: createdAtMs,
        ea: expiresAtMs,
        bc: baseCoords,
        mc: dispersedCoords,
        c: cityObj,
        im: extractedImages,
        ...(totalValidImages > extractedImages.length
          ? { ic: totalValidImages }
          : {}),
        f: activeFeatureKeys,
        ...(ownerObj ? { ow: ownerObj } : {}),
        ...(legacySources ? { sr: legacySources } : {}),
        sc: computeRelevanceScore(doc, activeFeatureKeys.length),
      };

      items.push(item);
    }

    // Compute stable content hash (excluding volatile timestamps) so ETag only changes when data changes!
    const contentDigest = crypto
      .createHash('sha256')
      .update(JSON.stringify(items))
      .digest('hex')
      .slice(0, 16);
    const etag = `W/"${marketSlug}-${SNAPSHOT_SCHEMA_VERSION}-${contentDigest}"`;

    const prev = this.snapshots.get(marketSlug);
    if (prev && prev.etag === etag) {
      // Exact same active items -> keep previous buffers & version untouched
      return prev;
    }

    const version = nowMs;
    const payload: MapIndexPayload = {
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      market: marketSlug,
      version,
      etag,
      generatedAt: nowMs,
      freshnessPolicy: {
        rentDays: RENT_FRESHNESS_DAYS,
        saleDays: SALE_FRESHNESS_DAYS,
      },
      counts: {
        total: items.length,
        rent: rentCount,
        sale: saleCount,
      },
      items,
    };

    const rawJson = JSON.stringify(payload);
    const rawBuffer = Buffer.from(rawJson, 'utf8');
    const gzipBuffer = zlib.gzipSync(rawBuffer, { level: 6 });
    const brotliBuffer = zlib.brotliCompressSync(rawBuffer, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
      },
    });

    // Build delta-tracking map & removal log
    const nextById = new Map<string, TrackedCatalogEntry>();
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const itemHash = crypto
        .createHash('sha1')
        .update(JSON.stringify(item))
        .digest('hex')
        .slice(0, 12);
      const prevEntry = prev?.byId.get(item._id);
      const changedAtMs =
        prevEntry && prevEntry.itemHash === itemHash
          ? prevEntry.changedAtMs
          : version;
      nextById.set(item._id, { item, itemHash, changedAtMs });
    }

    const cutoffRetention = nowMs - DELTA_HISTORY_RETENTION_MS;
    const nextRemovedLog: Array<{ id: string; removedAtMs: number }> = prev
      ? prev.removedLog.filter(
          (r) => r.removedAtMs >= cutoffRetention && !nextById.has(r.id),
        )
      : [];

    if (prev) {
      for (const oldId of prev.byId.keys()) {
        if (!nextById.has(oldId)) {
          nextRemovedLog.push({ id: oldId, removedAtMs: version });
        }
      }
    }

    const snapshot: CachedMarketSnapshot = {
      market: marketSlug,
      payload,
      rawBuffer,
      gzipBuffer,
      brotliBuffer,
      etag,
      version,
      generatedAt: nowMs,
      byId: nextById,
      removedLog: nextRemovedLog,
      bootedAtMs: prev ? prev.bootedAtMs : nowMs,
    };

    this.snapshots.set(marketSlug, snapshot);

    this.logger.log(
      `Rebuilt map snapshot [${marketSlug}]: ${items.length} fresh listings (${rentCount} rent, ${saleCount} sale) | raw ${(rawBuffer.length / 1024).toFixed(1)}KB -> gzip ${(gzipBuffer.length / 1024).toFixed(1)}KB / br ${(brotliBuffer.length / 1024).toFixed(1)}KB in ${Date.now() - startMs}ms`,
    );

    return snapshot;
  }

  private async runPeriodicMaintenance(): Promise<void> {
    const enabledMarkets = getEnabledMarketSlugs();
    for (const slug of enabledMarkets) {
      await this.rebuildMarketSnapshot(slug);
    }

    if (Date.now() - this.lastCityStatsRefreshMs >= CITY_STATS_REFRESH_INTERVAL_MS) {
      await this.refreshCityStatsFromFreshProperties();
    }
  }

  /**
   * Keeps `City.stats` (`propertyCount`, `averageRent`, `averagePrice`) aligned with
   * fresh active listings so popular neighborhoods reflect real current supply.
   */
  private async refreshCityStatsFromFreshProperties(): Promise<void> {
    this.lastCityStatsRefreshMs = Date.now();
    const now = new Date();
    const enabledMarkets = getEnabledMarketSlugs();

    const statsRows: Array<{
      _id: Types.ObjectId;
      propertyCount: number;
      avgRent: number | null;
      avgPrice: number | null;
    }> = await this.propertyModel.aggregate([
      {
        $match: {
          status: { $nin: [...INACTIVE_PROPERTY_STATUSES] },
          market: { $in: enabledMarkets },
          expiresAt: { $gt: now },
          city: { $ne: null },
        },
      },
      {
        $group: {
          _id: '$city',
          propertyCount: { $sum: 1 },
          avgRent: {
            $avg: {
              $cond: [
                { $and: [{ $eq: ['$type', 'rent'] }, { $gt: ['$rent', 0] }] },
                '$rent',
                null,
              ],
            },
          },
          avgPrice: {
            $avg: {
              $cond: [
                { $and: [{ $eq: ['$type', 'sale'] }, { $gt: ['$price', 0] }] },
                '$price',
                null,
              ],
            },
          },
        },
      },
    ]);

    const activeCityIds = statsRows.map((r) => r._id);
    const bulkOps: any[] = statsRows.map((row) => ({
      updateOne: {
        filter: { _id: row._id },
        update: {
          $set: {
            'stats.propertyCount': row.propertyCount,
            'stats.averageRent': row.avgRent ? Math.round(row.avgRent) : null,
            'stats.averagePrice': row.avgPrice ? Math.round(row.avgPrice) : null,
            'stats.lastUpdated': now,
          },
        },
      },
    }));

    // Zero out stale counts on enabled-market cities that currently have 0 fresh properties
    await this.cityModel.updateMany(
      {
        market: { $in: enabledMarkets },
        'stats.propertyCount': { $gt: 0 },
        ...(activeCityIds.length > 0 ? { _id: { $nin: activeCityIds } } : {}),
      },
      {
        $set: {
          'stats.propertyCount': 0,
          'stats.lastUpdated': now,
        },
      },
    );

    if (bulkOps.length > 0) {
      for (let i = 0; i < bulkOps.length; i += 500) {
        await this.cityModel.bulkWrite(bulkOps.slice(i, i + 500), {
          ordered: false,
        });
      }
    }
  }
}
