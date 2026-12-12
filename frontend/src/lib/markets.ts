export interface MarketBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface FrontendMarketConfig {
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
  /** Path under /public for fast per-market Fokontany autocomplete (lazy-loaded). */
  cityBundlePath: string;
}

export const FRESHNESS_POLICY = {
  rentDays: 30,
  saleDays: 60,
} as const;

/**
 * Mirrors backend `MADAGASCAR_MARKETS` registry.
 * Currently only Grand Antananarivo (4 districts) is active; additional cities
 * can be unlocked city-by-city by toggling `enabled: true`.
 */
export const MADAGASCAR_MARKETS: readonly FrontendMarketConfig[] = [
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
    cityBundlePath: '/data/markets/antananarivo.json',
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
    cityBundlePath: '/data/markets/toamasina.json',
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
    cityBundlePath: '/data/markets/antsirabe.json',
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
    cityBundlePath: '/data/markets/mahajanga.json',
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
    cityBundlePath: '/data/markets/nosy-be.json',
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
    cityBundlePath: '/data/markets/fianarantsoa.json',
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
    cityBundlePath: '/data/markets/toliara.json',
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
    cityBundlePath: '/data/markets/antsiranana.json',
  },
] as const;

export const DEFAULT_MARKET: FrontendMarketConfig =
  MADAGASCAR_MARKETS.find((m) => m.isDefault && m.enabled) ||
  MADAGASCAR_MARKETS[0];

export const DEFAULT_MARKET_SLUG = DEFAULT_MARKET.slug;

export function getEnabledMarkets(): FrontendMarketConfig[] {
  return MADAGASCAR_MARKETS.filter((m) => m.enabled);
}

export function getUpcomingMarkets(): FrontendMarketConfig[] {
  return MADAGASCAR_MARKETS.filter((m) => !m.enabled);
}

export function resolveFrontendMarket(requested?: string | null): FrontendMarketConfig {
  if (!requested) return DEFAULT_MARKET;
  const clean = requested
    .split(',')[0]
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-');
  const match = MADAGASCAR_MARKETS.find((m) => m.slug === clean && m.enabled);
  return match || DEFAULT_MARKET;
}
