import { apiFetch } from './api';

export interface CityLocation {
  _id: string;
  province: string;
  region: string;
  district: string;
  commune: string;
  fokontany: string;
  coords?: {
    lat: number;
    lng: number;
  };
  googlePlaceName?: string;
  isGoogleResult?: boolean;
}

function removeDiacritics(text = ''): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

const searchQueryCache = new Map<string, CityLocation[]>();

export const cityService = {
  searchCities: async (query: string, limit = 20): Promise<CityLocation[]> => {
    const clean = query.trim();
    if (!clean) return [];

    const cacheKey = `${removeDiacritics(clean.toLowerCase())}:${limit}`;
    const cached = searchQueryCache.get(cacheKey);
    if (cached && cached.length > 0) {
      return cached;
    }

    try {
      const data = await apiFetch<CityLocation[]>('/cities/search', {
        params: { q: clean, limit: String(limit) },
        timeoutMs: 8000,
      });
      if (Array.isArray(data)) {
        if (data.length > 0) {
          searchQueryCache.set(cacheKey, data);
        }
        return data;
      }
    } catch {
      // Ignore search failures and return empty array
    }

    return [];
  },
};
