import { Capacitor } from '@capacitor/core';
import { apiFetch, getApiBaseUrl } from './api';
import { DEFAULT_MARKET_SLUG } from '@/lib/markets';
import {
  MapIndexDeltaResponse,
  MapIndexPayload,
  applyMapIndexDelta,
  readPersistedMapSnapshot,
  writePersistedMapSnapshot,
} from '@/lib/mapCatalogCache';

const inFlightPrefetches = new Map<string, Promise<MapIndexPayload | null>>();

export function resolvePropertyHref(propertyId: string): string {
  const encoded = encodeURIComponent(propertyId);
  try {
    if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
      return `/property?id=${encoded}`;
    }
  } catch {
    // Web fallback
  }
  return `/properties/${encoded}`;
}

export function resolvePublicPropertyShareUrl(propertyId: string): string {
  const encoded = encodeURIComponent(propertyId);
  if (typeof window !== 'undefined') {
    const origin = window.location.origin || '';
    if (
      origin.startsWith('https://') &&
      !origin.includes('localhost') &&
      !Capacitor.isNativePlatform()
    ) {
      return `${origin}/properties/${encoded}`;
    }
  }
  return `https://www.tranogasy.mg/properties/${encoded}`;
}

export interface SearchPropertiesParams {
  page?: string | number;
  limit?: string | number;
  type?: string;
  houseType?: string;
  q?: string;
  cityId?: string;
  budgetMin?: string | number;
  budgetMax?: string | number;
  minRooms?: string | number;
  minBathrooms?: string | number;
  minArea?: string | number;
  insideToilet?: string;
  insideBathroom?: string;
  features?: string;
  lat?: string | number;
  lng?: string | number;
  radius?: string | number;
  sortBy?: string;
}

export const propertyService = {
  getPropertyById: (id: string) => {
    return apiFetch<any>(`/properties/${encodeURIComponent(id)}`);
  },

  /**
   * Fetches the pre-compressed slim map catalog snapshot for an active market.
   * Uses a CORS-simple GET (no custom auth headers) + `?etag=` conditional check for zero preflight latency.
   */
  getMapIndex: async (
    market: string = DEFAULT_MARKET_SLUG,
    etag?: string | null,
  ): Promise<{ notModified: true } | { notModified: false; data: MapIndexPayload }> => {
    const baseUrl = getApiBaseUrl();
    const params = new URLSearchParams({ market });
    if (etag) {
      params.set('etag', etag);
    }
    const url = `${baseUrl}/properties/map-index?${params.toString()}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
      });
      if (response.status === 304) {
        return { notModified: true };
      }
      if (!response.ok) {
        throw new Error(`Map index HTTP ${response.status}`);
      }
      const data = (await response.json()) as MapIndexPayload;
      return { notModified: false, data };
    } finally {
      clearTimeout(timeoutId);
    }
  },

  /**
   * Fetches incremental delta changes since `sinceVersionMs` (<2KB typical payload).
   */
  getMapIndexDelta: async (
    market: string = DEFAULT_MARKET_SLUG,
    sinceVersionMs: number,
  ): Promise<MapIndexDeltaResponse> => {
    return apiFetch<MapIndexDeltaResponse>('/properties/map-index/delta', {
      params: {
        market,
        since: String(Math.max(0, Math.floor(sinceVersionMs))),
      },
      omitAuth: true,
      timeoutMs: 12000,
    });
  },

  /**
   * Speculatively pre-warms the market map snapshot into memory + IndexedDB (deduplicated).
   * Safe to call on homepage idle or hover over "Carte Interactive".
   */
  prefetchMapIndex: async (
    market: string = DEFAULT_MARKET_SLUG,
  ): Promise<MapIndexPayload | null> => {
    if (typeof window === 'undefined') return null;

    const existing = inFlightPrefetches.get(market);
    if (existing) return existing;

    const task = (async () => {
      try {
        const cached = await readPersistedMapSnapshot(market);
        // Skip network if already freshly cached within the last 45s
        if (cached && Date.now() - cached.savedAt < 45_000) {
          return cached.payload;
        }

        if (cached?.payload?.version) {
          try {
            const delta = await propertyService.getMapIndexDelta(
              market,
              cached.payload.version,
            );
            const merged = applyMapIndexDelta(cached.payload, delta);
            await writePersistedMapSnapshot(merged);
            return merged;
          } catch {
            // Fall through to ETag snapshot fetch
          }
        }

        const res = await propertyService.getMapIndex(market, cached?.payload?.etag);
        if (res.notModified && cached) {
          await writePersistedMapSnapshot(cached.payload);
          return cached.payload;
        }
        if (!res.notModified && res.data?.items) {
          await writePersistedMapSnapshot(res.data);
          return res.data;
        }
        return cached?.payload || null;
      } catch {
        return null;
      } finally {
        inFlightPrefetches.delete(market);
      }
    })();

    inFlightPrefetches.set(market, task);
    return task;
  },

  getProperties: (params?: any) => {
    return apiFetch<any>('/properties', { params });
  },

  searchProperties: async (params?: SearchPropertiesParams) => {
    const cleanParams: Record<string, string> = {};
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
          cleanParams[key] = String(val);
        }
      });
    }
    try {
      return await apiFetch<any>('/properties/search', { params: cleanParams });
    } catch {
      // Fallback to paginated properties endpoint if /properties/search is unavailable on remote cold start
      return await apiFetch<any>('/properties', {
        params: {
          page: cleanParams.page || '1',
          limit: cleanParams.limit || '200',
        },
      });
    }
  },

  createProperty: (data: any) => {
    return apiFetch<any>('/properties', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getUserProperties: (userId: string) => {
    return apiFetch<any[]>(`/properties/user/${encodeURIComponent(userId)}`);
  },

  updateProperty: (propertyId: string, data: any) => {
    return apiFetch<any>(`/properties/${encodeURIComponent(propertyId)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteProperty: (propertyId: string) => {
    return apiFetch<any>(`/properties/${encodeURIComponent(propertyId)}`, {
      method: 'DELETE',
    });
  },

  getClaimableProperties: (authToken: string) => {
    return apiFetch<{
      claimableListings: Array<{
        _id: string;
        title: string;
        type: 'sale' | 'rent' | 'colocation' | string;
        price?: number | null;
        rent?: number | null;
        city?: {
          fokontany?: string;
          commune?: string;
          district?: string;
          region?: string;
        } | null;
        thumbnail?: string | null;
        matchedPhone?: string | null;
        sources?: {
          username?: string | null;
          avatar?: string | null;
        } | null;
      }>;
      suggestedProfile: {
        username: string | null;
        avatar: string | null;
      } | null;
    }>('/properties/claimable', {
      headers: {
        'x-auth-token': authToken,
      },
    });
  },

  claimProperties: (
    payload: {
      propertyIds: string[];
      adoptUsername?: boolean;
      adoptAvatar?: boolean;
    },
    authToken: string
  ) => {
    return apiFetch<{
      claimedCount: number;
      claimedIds: string[];
      user: Record<string, unknown>;
    }>('/properties/claim', {
      method: 'POST',
      headers: {
        'x-auth-token': authToken,
      },
      body: JSON.stringify(payload),
    });
  },
};
