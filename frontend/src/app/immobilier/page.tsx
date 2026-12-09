import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  ChevronRight,
  Compass,
  Home,
  Landmark,
  MapPin,
  Store,
} from 'lucide-react';
import Header from '@/components/Header';
import PropertyCard from '@/components/PropertyCard';
import SeoDirectoryFooter from '@/components/seo/SeoDirectoryFooter';
import { HOUSE_TYPE_VALUES, stripAccentsLower } from '@/lib/propertyTypes';
import {
  SEO_CATEGORY_INFO,
  SEO_LOCATIONS,
  SITE_LOCALE,
  SITE_NAME,
  SITE_URL,
  buildItemListJsonLd,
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

const CATEGORY_ICONS = {
  maison: Home,
  appartement: Building2,
  villa: Landmark,
  bureau: Building2,
  tsena: Store,
} as const;

export default async function ImmobilierHubPage() {
  const [rentResult, saleResult, popularCities] = await Promise.all([
    fetchServerProperties({ page: 1, limit: 8, type: 'rent', revalidateSeconds: 1800 }),
    fetchServerProperties({ page: 1, limit: 4, type: 'sale', revalidateSeconds: 1800 }),
    fetchServerPopularCities(50),
  ]);

  const totalListings = rentResult.total + saleResult.total;
  const antananarivoLocations = SEO_LOCATIONS.filter(
    (loc) => loc.parentCity === 'Antananarivo',
  );
  const provinceLocations = SEO_LOCATIONS.filter(
    (loc) => loc.parentCity !== 'Antananarivo',
  );

  // Aggregate live city stats per curated SEO neighborhood slug
  const locationStats = new Map<string, { count: number; avgRent: number | null }>();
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

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(hubJsonLd) }}
      />
      <Header />

      <div className="mx-auto w-full max-w-[2000px] px-4 sm:px-6 md:px-8 lg:px-28 xl:px-32 2xl:px-36 py-6 sm:py-10 space-y-12">
        {/* Breadcrumb */}
        <nav
          aria-label="Fil d'Ariane"
          className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400"
        >
          <Link href="/" className="hover:text-brand-green transition-colors">
            Accueil
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
          <span className="font-semibold text-zinc-800 dark:text-zinc-200">
            Immobilier Madagascar
          </span>
        </nav>

        {/* Hero Banner */}
        <section className="rounded-3xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-10 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-brand-green/15 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-brand-green">
              Annuaire Immobilier Madagascar
            </span>
            {totalListings > 0 && (
              <span className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-3 py-1 text-xs font-bold text-zinc-700 dark:text-zinc-300">
                {totalListings.toLocaleString('fr-FR')} annonces actives
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-white leading-tight max-w-4xl">
            Immobilier à Madagascar : Location &amp; Vente par Quartier
          </h1>

          <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 max-w-3xl leading-relaxed">
            Parcourez le marché immobilier malgache en toute transparence. Retrouvez nos annonces
            vérifiées de maisons, appartements, studios, villas, bureaux et tsena (
            <em>trano ahofa sy amidy</em>) classées par fokontany à Antananarivo et dans les
            grandes villes de Madagascar.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/immobilier/location"
              className="inline-flex items-center gap-2 rounded-full bg-brand-green text-white px-5 py-2.5 text-sm font-bold shadow-sm hover:opacity-95 transition-opacity"
            >
              <span>Locations ({rentResult.total.toLocaleString('fr-FR')})</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/immobilier/vente"
              className="inline-flex items-center gap-2 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 px-5 py-2.5 text-sm font-bold shadow-sm hover:opacity-90 transition-opacity"
            >
              <span>Ventes ({saleResult.total.toLocaleString('fr-FR')})</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/search"
              className="inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 px-5 py-2.5 text-sm font-bold hover:border-brand-green transition-colors"
            >
              <Compass className="h-4 w-4 text-brand-green" />
              <span>Carte Interactive</span>
            </Link>
          </div>
        </section>

        {/* Browse by Property Type */}
        <section className="space-y-4">
          <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
            Parcourir par type de bien
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {HOUSE_TYPE_VALUES.map((ht) => {
              const info = SEO_CATEGORY_INFO[ht];
              const Icon = CATEGORY_ICONS[ht];
              return (
                <div
                  key={ht}
                  className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col justify-between gap-4 shadow-2xs"
                >
                  <div className="space-y-2">
                    <div className="h-10 w-10 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-extrabold text-base text-zinc-900 dark:text-white">
                      {info.plural}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {info.malagasyAlias}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                    <Link
                      href={`/immobilier/location/${ht}`}
                      className="flex-1 text-center rounded-full bg-zinc-100 dark:bg-zinc-800 hover:bg-brand-green hover:text-white px-3 py-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-200 transition-colors"
                    >
                      Location
                    </Link>
                    <Link
                      href={`/immobilier/vente/${ht}`}
                      className="flex-1 text-center rounded-full border border-zinc-200 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-white px-3 py-1.5 text-xs font-bold text-zinc-700 dark:text-zinc-300 transition-colors"
                    >
                      Vente
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Antananarivo Neighborhoods Directory */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
                Quartiers d’Antananarivo (Location &amp; Trano Ahofa)
              </h2>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                Accédez aux loyers moyens et aux biens disponibles dans les quartiers clés de Tana.
              </p>
            </div>
            <Link
              href="/immobilier/location/antananarivo"
              className="text-xs sm:text-sm font-bold text-brand-green hover:underline inline-flex items-center gap-1"
            >
              Tout Antananarivo <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {antananarivoLocations.map((loc) => {
              const stat = locationStats.get(loc.slug);
              return (
                <Link
                  key={loc.slug}
                  href={`/immobilier/location/${loc.slug}`}
                  className="group rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 hover:border-brand-green transition-all shadow-2xs flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-zinc-900 dark:text-white group-hover:text-brand-green transition-colors">
                        {loc.name}
                      </h3>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {loc.zoneLabel}
                      </p>
                    </div>
                    <MapPin className="h-4 w-4 text-zinc-400 group-hover:text-brand-green shrink-0 transition-colors" />
                  </div>
                  <div className="flex items-center justify-between text-[11px] pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                    <span className="font-semibold text-zinc-600 dark:text-zinc-300">
                      {stat?.count ? `${stat.count}+ annonces` : 'Voir les biens'}
                    </span>
                    {stat?.avgRent ? (
                      <span className="font-bold text-brand-green">
                        Moy. {formatAriary(stat.avgRent)}
                      </span>
                    ) : (
                      <span className="font-semibold text-brand-green">Explorer →</span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Province Cities */}
        <section className="space-y-4">
          <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
            Grandes villes de Madagascar
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
            {provinceLocations.map((loc) => (
              <Link
                key={loc.slug}
                href={`/immobilier/location/${loc.slug}`}
                className="group rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 hover:border-brand-green transition-colors text-center"
              >
                <p className="font-bold text-sm text-zinc-900 dark:text-white group-hover:text-brand-green transition-colors">
                  {loc.name}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {loc.region}
                </p>
              </Link>
            ))}
          </div>
        </section>

        {/* Latest Rentals SSR Grid */}
        {rentResult.properties.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
                Dernières locations vérifiées à Madagascar
              </h2>
              <Link
                href="/immobilier/location"
                className="text-xs sm:text-sm font-bold text-brand-green hover:underline inline-flex items-center gap-1"
              >
                Voir toutes les locations <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {rentResult.properties.map((prop, idx) => (
                <PropertyCard key={prop._id} property={prop} priority={idx < 4} />
              ))}
            </div>
          </section>
        )}

        {/* Latest Sales SSR Grid */}
        {saleResult.properties.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
                Derniers biens immobiliers à vendre
              </h2>
              <Link
                href="/immobilier/vente"
                className="text-xs sm:text-sm font-bold text-brand-green hover:underline inline-flex items-center gap-1"
              >
                Voir toutes les ventes <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {saleResult.properties.map((prop) => (
                <PropertyCard key={prop._id} property={prop} />
              ))}
            </div>
          </section>
        )}
      </div>

      <SeoDirectoryFooter showFaq={false} totalListings={totalListings} />
    </div>
  );
}
