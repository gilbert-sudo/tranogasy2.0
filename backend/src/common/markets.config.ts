export interface MarketBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface MarketMatchRules {
  /** Normalized lowercase region names (accents stripped). */
  regions: string[];
  /** Normalized lowercase district names (accents stripped). */
  districts: string[];
}

export interface MarketConfig {
  slug: string;
  name: string;
  displayName: string;
  regionLabel: string;
  enabled: boolean;
  isDefault?: boolean;
  center: { lat: number; lng: number };
  defaultZoom: number;
  minZoom: number;
  bounds: MarketBounds;
  matchRules: MarketMatchRules;
}

export function normalizeAdminName(value?: string | null): string {
  if (!value || typeof value !== 'string') return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[-–—_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Centralized city-by-city expansion registry.
 * Currently only Grand Antananarivo (4 metropolitan districts) is enabled.
 * Expanding to Toamasina, Nosy Be, Antsirabe, etc. only requires flipping `enabled: true`.
 */
export const MADAGASCAR_MARKETS: readonly MarketConfig[] = [
  {
    slug: 'antananarivo',
    name: 'Antananarivo',
    displayName: 'Antananarivo, Madagascar',
    regionLabel: 'Grand Antananarivo (Analamanga)',
    enabled: true,
    isDefault: true,
    center: { lat: -18.8875, lng: 47.5237 },
    defaultZoom: 13,
    minZoom: 10,
    bounds: {
      south: -19.16,
      west: 47.26,
      north: -18.66,
      east: 47.76,
    },
    matchRules: {
      regions: ['analamanga'],
      districts: [
        'antananarivo renivohitra',
        'antananarivo atsimondrano',
        'antananarivo avaradrano',
        'ambohidratrimo',
      ],
    },
  },
  {
    slug: 'toamasina',
    name: 'Toamasina',
    displayName: 'Toamasina, Madagascar',
    regionLabel: 'Atsinanana',
    enabled: false,
    center: { lat: -18.1492, lng: 49.4023 },
    defaultZoom: 13,
    minZoom: 10,
    bounds: {
      south: -18.3,
      west: 49.25,
      north: -17.98,
      east: 49.55,
    },
    matchRules: {
      regions: ['atsinanana'],
      districts: ['toamasina i', 'toamasina ii'],
    },
  },
  {
    slug: 'antsirabe',
    name: 'Antsirabe',
    displayName: 'Antsirabe, Madagascar',
    regionLabel: 'Vakinankaratra',
    enabled: false,
    center: { lat: -19.8659, lng: 47.0333 },
    defaultZoom: 13,
    minZoom: 10,
    bounds: {
      south: -20.02,
      west: 46.88,
      north: -19.72,
      east: 47.18,
    },
    matchRules: {
      regions: ['vakinankaratra'],
      districts: ['antsirabe i', 'antsirabe ii'],
    },
  },
  {
    slug: 'mahajanga',
    name: 'Mahajanga',
    displayName: 'Mahajanga, Madagascar',
    regionLabel: 'Boeny',
    enabled: false,
    center: { lat: -15.7167, lng: 46.3167 },
    defaultZoom: 13,
    minZoom: 10,
    bounds: {
      south: -15.88,
      west: 46.15,
      north: -15.55,
      east: 46.5,
    },
    matchRules: {
      regions: ['boeny'],
      districts: ['mahajanga i', 'mahajanga ii'],
    },
  },
  {
    slug: 'nosy-be',
    name: 'Nosy Be',
    displayName: 'Nosy Be, Madagascar',
    regionLabel: 'Diana',
    enabled: false,
    center: { lat: -13.3167, lng: 48.2667 },
    defaultZoom: 12,
    minZoom: 10,
    bounds: {
      south: -13.48,
      west: 48.12,
      north: -13.15,
      east: 48.42,
    },
    matchRules: {
      regions: ['diana'],
      districts: ['nosy be'],
    },
  },
  {
    slug: 'fianarantsoa',
    name: 'Fianarantsoa',
    displayName: 'Fianarantsoa, Madagascar',
    regionLabel: 'Haute Matsiatra',
    enabled: false,
    center: { lat: -21.4527, lng: 47.0857 },
    defaultZoom: 13,
    minZoom: 10,
    bounds: {
      south: -21.6,
      west: 46.94,
      north: -21.3,
      east: 47.24,
    },
    matchRules: {
      regions: ['haute matsiatra', 'matsiatra ambony'],
      districts: ['fianarantsoa i', 'fianarantsoa ii', 'lalangina', 'isandra'],
    },
  },
  {
    slug: 'toliara',
    name: 'Toliara',
    displayName: 'Toliara, Madagascar',
    regionLabel: 'Atsimo-Andrefana',
    enabled: false,
    center: { lat: -23.35, lng: 43.6667 },
    defaultZoom: 13,
    minZoom: 10,
    bounds: {
      south: -23.52,
      west: 43.52,
      north: -23.18,
      east: 43.84,
    },
    matchRules: {
      regions: ['atsimo andrefana'],
      districts: ['toliara i', 'toliara ii'],
    },
  },
  {
    slug: 'antsiranana',
    name: 'Antsiranana',
    displayName: 'Antsiranana, Madagascar',
    regionLabel: 'Diana',
    enabled: false,
    center: { lat: -12.2787, lng: 49.2917 },
    defaultZoom: 13,
    minZoom: 10,
    bounds: {
      south: -12.45,
      west: 49.14,
      north: -12.14,
      east: 49.45,
    },
    matchRules: {
      regions: ['diana'],
      districts: ['antsiranana i', 'antsiranana ii'],
    },
  },
] as const;

export const MARKET_BY_SLUG: Record<string, MarketConfig> = Object.fromEntries(
  MADAGASCAR_MARKETS.map((m) => [m.slug, m]),
);

export const DEFAULT_MARKET_SLUG =
  MADAGASCAR_MARKETS.find((m) => m.isDefault && m.enabled)?.slug ||
  MADAGASCAR_MARKETS.find((m) => m.enabled)?.slug ||
  'antananarivo';

export function getEnabledMarkets(): MarketConfig[] {
  return MADAGASCAR_MARKETS.filter((m) => m.enabled);
}

export function getEnabledMarketSlugs(): string[] {
  return getEnabledMarkets().map((m) => m.slug);
}

export function getPublicMarketsCatalog() {
  return MADAGASCAR_MARKETS.map((m) => ({
    slug: m.slug,
    name: m.name,
    displayName: m.displayName,
    regionLabel: m.regionLabel,
    enabled: m.enabled,
    isDefault: Boolean(m.isDefault),
    center: m.center,
    defaultZoom: m.defaultZoom,
    minZoom: m.minZoom,
    bounds: m.bounds,
  }));
}

/**
 * Resolves a requested market query parameter to a valid enabled market slug.
 * Falls back to the default enabled market (`antananarivo`) if unknown or not yet enabled.
 */
export function resolveActiveMarketSlug(requested?: string | null): string {
  if (!requested || typeof requested !== 'string') {
    return DEFAULT_MARKET_SLUG;
  }
  const normalized = normalizeAdminName(requested).replace(/\s+/g, '-');
  const direct = MARKET_BY_SLUG[normalized];
  if (direct && direct.enabled) {
    return direct.slug;
  }
  // Support matching by display city name like "Antananarivo, Madagascar"
  const head = normalizeAdminName(requested.split(',')[0]).replace(/\s+/g, '-');
  const byHead = MARKET_BY_SLUG[head];
  if (byHead && byHead.enabled) {
    return byHead.slug;
  }
  return DEFAULT_MARKET_SLUG;
}

/**
 * Maps a City document (province/region/district/commune) to its canonical market slug.
 * Returns `'other'` for valid cities outside configured metropolitan markets, or `null` if city is missing.
 */
export function resolveMarketSlugForCity(
  city?: {
    province?: string | null;
    region?: string | null;
    district?: string | null;
    commune?: string | null;
    fokontany?: string | null;
  } | null,
): string | null {
  if (!city || typeof city !== 'object') return null;

  const normRegion = normalizeAdminName(city.region);
  const normDistrict = normalizeAdminName(city.district);
  const normCommune = normalizeAdminName(city.commune);

  if (!normRegion && !normDistrict && !normCommune) {
    return null;
  }

  for (const market of MADAGASCAR_MARKETS) {
    const regionMatches =
      market.matchRules.regions.length === 0 ||
      !normRegion ||
      market.matchRules.regions.includes(normRegion);

    if (!regionMatches) continue;

    if (
      normDistrict &&
      market.matchRules.districts.some(
        (d) => normDistrict === d || normDistrict.startsWith(`${d} `),
      )
    ) {
      return market.slug;
    }
  }

  return 'other';
}

export function isCityInMarket(
  city:
    | {
        province?: string | null;
        region?: string | null;
        district?: string | null;
        commune?: string | null;
      }
    | null
    | undefined,
  marketSlug: string,
): boolean {
  return resolveMarketSlugForCity(city) === marketSlug;
}

export function isCityInEnabledMarket(
  city:
    | {
        province?: string | null;
        region?: string | null;
        district?: string | null;
        commune?: string | null;
      }
    | null
    | undefined,
): boolean {
  const slug = resolveMarketSlugForCity(city);
  return Boolean(slug && MARKET_BY_SLUG[slug]?.enabled);
}
