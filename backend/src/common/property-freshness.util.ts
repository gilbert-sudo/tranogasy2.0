import { Types } from 'mongoose';
import { DEFAULT_MARKET_SLUG, resolveActiveMarketSlug } from './markets.config';

export const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Listing freshness policy:
 * - Rentals (`rent`): 30 days (1 month)
 * - Sales (`sale`): 60 days (2 months)
 */
export const RENT_FRESHNESS_DAYS = 30;
export const SALE_FRESHNESS_DAYS = 60;

export const INACTIVE_PROPERTY_STATUSES = [
  'canceled',
  'unavailable',
  'occupated',
] as const;

export function getFreshnessDaysForType(type?: string | null): number {
  return type === 'sale' ? SALE_FRESHNESS_DAYS : RENT_FRESHNESS_DAYS;
}

export function getFreshnessWindowMsForType(type?: string | null): number {
  return getFreshnessDaysForType(type) * MS_PER_DAY;
}

export function parseValidDate(value?: Date | string | number | null): Date | null {
  if (value === null || value === undefined) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Computes the canonical expiration timestamp for a property given its offer type and reference date.
 */
export function computePropertyExpiresAt(
  type?: string | null,
  referenceDate?: Date | string | number | null,
): Date {
  const base = parseValidDate(referenceDate) || new Date();
  return new Date(base.getTime() + getFreshnessWindowMsForType(type));
}

/**
 * Resolves the effective expiration timestamp of an existing property document
 * (uses explicit `expiresAt` when set, otherwise falls back to `created_at` + window).
 */
export function getEffectiveExpiresAt(property?: {
  type?: string | null;
  created_at?: Date | string | number | null;
  expiresAt?: Date | string | number | null;
} | null): Date | null {
  if (!property) return null;
  const explicit = parseValidDate(property.expiresAt);
  if (explicit) return explicit;
  const created = parseValidDate(property.created_at);
  if (!created) return null;
  return computePropertyExpiresAt(property.type, created);
}

/**
 * Returns true if the property has exceeded its freshness window (30d rent / 60d sale).
 */
export function isPropertyTimeExpired(
  property?: {
    type?: string | null;
    created_at?: Date | string | number | null;
    expiresAt?: Date | string | number | null;
  } | null,
  nowMs: number = Date.now(),
): boolean {
  const expiresAt = getEffectiveExpiresAt(property);
  if (!expiresAt) return false;
  return expiresAt.getTime() <= nowMs;
}

/**
 * Returns true if the property has an unavailable/inactive status OR is past its freshness window.
 */
export function isPropertyUnavailableOrExpired(
  property?: {
    type?: string | null;
    status?: string | null;
    created_at?: Date | string | number | null;
    expiresAt?: Date | string | number | null;
  } | null,
  nowMs: number = Date.now(),
): boolean {
  if (!property) return true;
  if (
    property.status &&
    (INACTIVE_PROPERTY_STATUSES as readonly string[]).includes(property.status)
  ) {
    return true;
  }
  return isPropertyTimeExpired(property, nowMs);
}

export function getFreshnessCutoffDate(
  type: 'rent' | 'sale',
  now: Date = new Date(),
): Date {
  return new Date(now.getTime() - getFreshnessWindowMsForType(type));
}

/**
 * Builds the MongoDB `$and` conditions enforcing:
 * 1. Active status (excludes `canceled`, `unavailable`, `occupated`)
 * 2. Freshness window (<= 30 days for `rent`, <= 60 days for `sale`)
 * 3. Active market scope (Grand Antananarivo by default, expandable city-by-city)
 *
 * When `useIndexedFieldsOnly` is true (after startup backfill completes), uses single indexed
 * predicates (`market` + `expiresAt`) for optimal MongoDB compound index scans.
 * Otherwise includes safe fallbacks for legacy unbackfilled documents.
 */
export function buildPublicActivePropertyConditions(options?: {
  now?: Date;
  market?: string | null;
  type?: string | null;
  useIndexedFieldsOnly?: boolean;
  fallbackMarketCityIds?: Types.ObjectId[];
}): Record<string, any>[] {
  const now = options?.now || new Date();
  const marketSlug = resolveActiveMarketSlug(options?.market || DEFAULT_MARKET_SLUG);
  const typeFilter =
    options?.type === 'rent' || options?.type === 'sale' ? options.type : null;
  const useStrict = Boolean(options?.useIndexedFieldsOnly);

  const conditions: Record<string, any>[] = [
    { status: { $nin: [...INACTIVE_PROPERTY_STATUSES] } },
  ];

  // Market condition
  if (useStrict || !options?.fallbackMarketCityIds?.length) {
    conditions.push({ market: marketSlug });
  } else {
    conditions.push({
      $or: [
        { market: marketSlug },
        {
          $and: [
            { $or: [{ market: null }, { market: { $exists: false } }] },
            { city: { $in: options.fallbackMarketCityIds } },
          ],
        },
      ],
    });
  }

  // Freshness condition
  if (useStrict) {
    conditions.push({ expiresAt: { $gt: now } });
  } else {
    const rentCutoff = getFreshnessCutoffDate('rent', now);
    const saleCutoff = getFreshnessCutoffDate('sale', now);
    const missingExpiresCondition = {
      $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }],
    };

    if (typeFilter === 'rent') {
      conditions.push({
        $or: [
          { expiresAt: { $gt: now } },
          { $and: [missingExpiresCondition, { created_at: { $gte: rentCutoff } }] },
        ],
      });
    } else if (typeFilter === 'sale') {
      conditions.push({
        $or: [
          { expiresAt: { $gt: now } },
          { $and: [missingExpiresCondition, { created_at: { $gte: saleCutoff } }] },
        ],
      });
    } else {
      conditions.push({
        $or: [
          { expiresAt: { $gt: now } },
          {
            $and: [
              missingExpiresCondition,
              { type: 'sale' },
              { created_at: { $gte: saleCutoff } },
            ],
          },
          {
            $and: [
              missingExpiresCondition,
              { type: { $ne: 'sale' } },
              { created_at: { $gte: rentCutoff } },
            ],
          },
        ],
      });
    }
  }

  return conditions;
}
