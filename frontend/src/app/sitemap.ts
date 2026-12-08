import type { MetadataRoute } from 'next';
import { HOUSE_TYPE_VALUES } from '@/lib/propertyTypes';
import {
  SEO_LOCATIONS,
  SITE_URL,
  fetchServerSitemapProperties,
} from '@/lib/seo';

export const revalidate = 3600; // Revalidate sitemap hourly (ISR)

const TOP_NEIGHBORHOOD_SLUGS_FOR_COMBOS = [
  'antananarivo',
  'ambohipo',
  'itaosy',
  '67ha',
  'ivandry',
  'ambolokandrina',
  'ambatobe',
  'ankorondrano',
  'analamahitsy',
  'nanisana',
  'andoharanofotsy',
  'ambohibao',
  'talatamaty',
  'alasora',
  'ambatoroka',
  'mandroseza',
  'analakely',
  'ilafy',
  'toamasina',
  'nosy-be',
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: 'hourly',
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/immobilier`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/immobilier/location`,
      lastModified: now,
      changeFrequency: 'hourly',
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/immobilier/vente`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/search`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/explore`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/pricing`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/create-listing`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
  ];

  // Transaction × Property Type hubs
  for (const tx of ['location', 'vente'] as const) {
    for (const houseType of HOUSE_TYPE_VALUES) {
      entries.push({
        url: `${SITE_URL}/immobilier/${tx}/${houseType}`,
        lastModified: now,
        changeFrequency: tx === 'location' ? 'daily' : 'weekly',
        priority: tx === 'location' ? 0.9 : 0.8,
      });
    }
  }

  // Transaction × Location hubs
  for (const loc of SEO_LOCATIONS) {
    entries.push({
      url: `${SITE_URL}/immobilier/location/${loc.slug}`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: loc.priority >= 90 ? 0.88 : 0.8,
    });
    if (loc.priority >= 84) {
      entries.push({
        url: `${SITE_URL}/immobilier/vente/${loc.slug}`,
        lastModified: now,
        changeFrequency: 'weekly',
        priority: 0.75,
      });
    }
  }

  // High-intent Transaction × Category × Top Neighborhood combos
  for (const locSlug of TOP_NEIGHBORHOOD_SLUGS_FOR_COMBOS) {
    for (const houseType of ['maison', 'appartement', 'villa'] as const) {
      entries.push({
        url: `${SITE_URL}/immobilier/location/${houseType}/${locSlug}`,
        lastModified: now,
        changeFrequency: 'daily',
        priority: locSlug === 'antananarivo' ? 0.9 : 0.82,
      });
    }
  }
  for (const locSlug of ['antananarivo', 'ankorondrano', 'analakely', 'antaninarenina', '67ha', 'tanjombato'] as const) {
    entries.push({
      url: `${SITE_URL}/immobilier/location/bureau/${locSlug}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.78,
    });
    entries.push({
      url: `${SITE_URL}/immobilier/location/tsena/${locSlug}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.78,
    });
  }
  for (const houseType of ['maison', 'villa', 'appartement'] as const) {
    entries.push({
      url: `${SITE_URL}/immobilier/vente/${houseType}/antananarivo`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  // Individual property listing pages with Google Image Sitemap support
  const properties = await fetchServerSitemapProperties();
  for (const item of properties) {
    if (!item._id) continue;
    const lastModRaw = item.updated_at || item.created_at;
    const lastMod = lastModRaw ? new Date(lastModRaw) : now;
    const validLastMod = Number.isNaN(lastMod.getTime()) ? now : lastMod;
    const cleanImage =
      item.image &&
      item.image.startsWith('https://') &&
      !item.image.includes('&')
        ? item.image
        : null;

    entries.push({
      url: `${SITE_URL}/properties/${encodeURIComponent(item._id)}`,
      lastModified: validLastMod,
      changeFrequency: 'weekly',
      priority: 0.72,
      ...(cleanImage ? { images: [cleanImage] } : {}),
    });
  }

  return entries;
}
