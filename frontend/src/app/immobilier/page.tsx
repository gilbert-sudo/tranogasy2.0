import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import SearchEngineShell, {
  SearchSeoContext,
} from '@/components/search/SearchEngineShell';
import { DEFAULT_MARKET_SLUG } from '@/lib/markets';
import { HOUSE_TYPE_VALUES, stripAccentsLower } from '@/lib/propertyTypes';
import {
  SEO_CATEGORY_INFO,
  SEO_LOCATIONS,
  SITE_LOCALE,
  SITE_NAME,
  SITE_URL,
  buildItemListJsonLd,
  fetchServerMapIndex,
  fetchServerPopularCities,
  fetchServerProperties,
  formatAriary,
  safeJsonLd,
} from '@/lib/seo';

export const revalidate = 1800; // ISR 30 minutes (aligned with scraper cadence)

export const metadata: Metadata = {
  title: 'Immobilier Madagascar — Location & Vente par Quartier à Antananarivo',
  description:
    'Explorez toutes les annonces immobilières à Madagascar par quartier et type de bien : location maison, appartement, villa, bureau, tsena (trano ahofa) et vente immobilière à Antananarivo, Toamasina, Nosy Be et Mahajanga.',
  alternates: {
    canonical: `${SITE_URL}/immobilier`,
  },
  openGraph: {
    type: 'website',
    locale: SITE_LOCALE,
    siteName: SITE_NAME,
    url: `${SITE_URL}/immobilier`,
    title: 'Immobilier Madagascar — Annonces par Quartier | TranoGasy',
    description:
      'Toutes les maisons, appartements, villas, bureaux et tsena à louer ou à vendre à Antananarivo et partout à Madagascar.',
    images: [
      {
        url: `${SITE_URL}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: 'TranoGasy — Immobilier Madagascar',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Immobilier Madagascar — Annonces par Quartier | TranoGasy',
    description:
      'Toutes les maisons, appartements, villas, bureaux et tsena à louer ou à vendre à Antananarivo et partout à Madagascar.',
    images: [`${SITE_URL}/opengraph-image`],
  },
};

function SearchBootFallback() {
  return (
    <div className="w-full h-[100dvh] -mb-16 md:-mb-24 lg:-mb-8 bg-zinc-50 dark:bg-zinc-950 flex flex-col items-center justify-center p-6 select-none">
      <div className="relative flex items-center justify-center mb-5">
        <span className="w-20 h-20 rounded-full bg-brand-green/20 animate-radar-wave absolute" />
        <div className="w-14 h-14 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 flex items-center justify-center shadow-2xl">
          <span className="w-3.5 h-3.5 rounded-full bg-brand-green animate-ping" />
        </div>
      </div>
      <p className="font-outfit font-light text-sm sm:text-base text-zinc-600 dark:text-zinc-400 tracking-wide">
        Chargement des annonces…
      </p>
    </div>
  );
}

export default async function ImmobilierHubPage() {
  const [initialSnapshot, rentResult, saleResult, popularCities] =
    await Promise.all([
      fetchServerMapIndex(DEFAULT_MARKET_SLUG, 60),
      fetchServerProperties({
        page: 1,
        limit: 8,
        type: 'rent',
        revalidateSeconds: 1800,
      }),
      fetchServerProperties({
        page: 1,
        limit: 4,
        type: 'sale',
        revalidateSeconds: 1800,
      }),
      fetchServerPopularCities(50),
    ]);

  const antananarivoLocations = SEO_LOCATIONS.filter(
    (loc) => loc.parentCity === 'Antananarivo',
  );
  const provinceLocations = SEO_LOCATIONS.filter(
    (loc) => loc.parentCity !== 'Antananarivo',
  );

  // Aggregate live city stats per curated SEO neighborhood slug
  const locationStats = new Map<
    string,
    { count: number; avgRent: number | null }
  >();
  for (const loc of SEO_LOCATIONS) {
    const q = stripAccentsLower(loc.query);
    let count = 0;
    let rentWeightedSum = 0;
    let rentWeight = 0;
    for (const city of popularCities) {
      const hay = stripAccentsLower(
        `${city.fokontany || ''} ${city.commune || ''} ${city.district || ''} ${city.region || ''}`,
      );
      if (hay.includes(q)) {
        const c = Number(city.stats?.propertyCount || 0);
        const avg = Number(city.stats?.averageRent || 0);
        count += c;
        if (c > 0 && avg > 0) {
          rentWeightedSum += avg * c;
          rentWeight += c;
        }
      }
    }
    if (count > 0) {
      locationStats.set(loc.slug, {
        count,
        avgRent: rentWeight > 0 ? Math.round(rentWeightedSum / rentWeight) : null,
      });
    }
  }

  const seoContext: SearchSeoContext = {
    routeKey: '/immobilier',
    heading: 'Immobilier à Madagascar',
    subtitle:
      'Location & vente par quartier · Maisons, appartements, villas, bureaux et tsena vérifiés',
    initialFilters: {
      type: 'rent',
      houseType: 'all',
      query: '',
    },
  };

  const hubJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: 'Immobilier Madagascar — Annonces par quartier et type de bien',
        url: `${SITE_URL}/immobilier`,
        inLanguage: 'fr-MG',
        description:
          'Annuaire complet des biens immobiliers en location et en vente à Antananarivo et partout à Madagascar.',
      },
      ...(rentResult.properties.length > 0
        ? [
            buildItemListJsonLd(
              rentResult.properties,
              'Dernières locations immobilières à Madagascar',
              `${SITE_URL}/immobilier`,
            ),
          ]
        : []),
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Immobilier Madagascar',
            item: `${SITE_URL}/immobilier`,
          },
        ],
      },
    ],
  };

  const editorialDirectoryFooter = (
    <footer className="border-t border-zinc-200/70 dark:border-zinc-800/80 pt-10 sm:pt-12 space-y-10 font-outfit">
      <nav
        aria-label="Fil d'Ariane"
        className="flex items-center gap-1.5 text-xs text-zinc-400 dark:text-zinc-500"
      >
        <Link
          href="/"
          className="hover:text-zinc-900 dark:hover:text-white transition-colors"
        >
          Accueil
        </Link>
        <ChevronRight className="h-3 w-3 opacity-60" />
        <span className="font-medium text-zinc-600 dark:text-zinc-300">
          Immobilier Madagascar
        </span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-2.5">
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-white tracking-tight">
              Location &amp; vente par type de bien
            </h2>
            <p className="text-sm font-light text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Parcourez nos annonces vérifiées de maisons, appartements, studios,
              villas, bureaux et tsena (<em>trano ahofa sy amidy</em>) à
              Antananarivo et dans les grandes villes de Madagascar.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm font-light">
            {HOUSE_TYPE_VALUES.map((ht) => (
              <Link
                key={`rent-${ht}`}
                href={`/immobilier/location/${ht}`}
                className="text-zinc-600 dark:text-zinc-400 hover:text-brand-green transition-colors truncate"
              >
                Location {SEO_CATEGORY_INFO[ht].singular}
              </Link>
            ))}
            {HOUSE_TYPE_VALUES.map((ht) => (
              <Link
                key={`sale-${ht}`}
                href={`/immobilier/vente/${ht}`}
                className="text-zinc-600 dark:text-zinc-400 hover:text-brand-green transition-colors truncate"
              >
                Vente {SEO_CATEGORY_INFO[ht].singular}
              </Link>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-8">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white tracking-tight">
              Quartiers d&apos;Antananarivo
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2.5 text-sm font-light">
              {antananarivoLocations.map((loc) => {
                const stat = locationStats.get(loc.slug);
                return (
                  <Link
                    key={loc.slug}
                    href={`/immobilier/location/${loc.slug}`}
                    className="group flex flex-col"
                  >
                    <span className="text-zinc-700 dark:text-zinc-300 group-hover:text-brand-green transition-colors truncate">
                      {loc.name}
                    </span>
                    {stat?.avgRent && (
                      <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                        moy. {formatAriary(stat.avgRent)}/mois
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>

          {provinceLocations.length > 0 && (
            <div className="space-y-3 pt-6 border-t border-zinc-200/60 dark:border-zinc-800/70">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white tracking-tight">
                Autres villes de Madagascar
              </h3>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-light">
                {provinceLocations.map((loc) => (
                  <Link
                    key={loc.slug}
                    href={`/immobilier/location/${loc.slug}`}
                    className="text-zinc-600 dark:text-zinc-400 hover:text-brand-green transition-colors"
                  >
                    Location {loc.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </footer>
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(hubJsonLd) }}
      />
      <Suspense fallback={<SearchBootFallback />}>
        <SearchEngineShell
          initialSnapshot={initialSnapshot}
          seoContext={seoContext}
          footerSlot={editorialDirectoryFooter}
        />
      </Suspense>
    </>
  );
}
