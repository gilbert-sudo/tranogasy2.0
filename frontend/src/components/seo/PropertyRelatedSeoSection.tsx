import Link from 'next/link';
import { ArrowRight, ChevronRight, MapPin } from 'lucide-react';
import PropertyCard from '@/components/PropertyCard';
import { APP_PLATFORM } from '@/lib/platform';
import { normalizeHouseType } from '@/lib/propertyTypes';
import {
  SEO_CATEGORY_INFO,
  SeoPropertySummary,
  SeoTransaction,
  capitalizePlaceName,
  matchPropertyLocationSlug,
} from '@/lib/seo';

interface PropertyRelatedSeoSectionProps {
  property: SeoPropertySummary;
  relatedProperties: SeoPropertySummary[];
}

export default function PropertyRelatedSeoSection({
  property,
  relatedProperties,
}: PropertyRelatedSeoSectionProps) {
  if (APP_PLATFORM !== 'web') {
    return null;
  }

  const txSlug: SeoTransaction = property.type === 'sale' ? 'vente' : 'location';
  const txLabel = txSlug === 'vente' ? 'Vente' : 'Location';
  const canonicalType = normalizeHouseType(property.houseType);
  const categoryInfo = canonicalType ? SEO_CATEGORY_INFO[canonicalType] : null;
  const locationMatch = matchPropertyLocationSlug(property);
  const placeName =
    locationMatch?.name ||
    capitalizePlaceName(property.city?.fokontany) ||
    capitalizePlaceName(property.city?.commune) ||
    'Madagascar';

  const filteredRelated = relatedProperties
    .filter((item) => item._id !== property._id)
    .slice(0, 4);

  const hubHref =
    locationMatch && canonicalType
      ? `/immobilier/${txSlug}/${canonicalType}/${locationMatch.slug}`
      : locationMatch
      ? `/immobilier/${txSlug}/${locationMatch.slug}`
      : canonicalType
      ? `/immobilier/${txSlug}/${canonicalType}`
      : `/immobilier/${txSlug}`;

  return (
    <section
      aria-label="Navigation et annonces similaires"
      className="border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-950"
    >
      <div className="mx-auto max-w-[1680px] px-4 sm:px-5 md:px-8 lg:px-12 xl:px-16 2xl:px-20 py-8 sm:py-10 space-y-8">
        {/* Crawlable Breadcrumb Bar */}
        <nav
          aria-label="Fil d'Ariane"
          className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400"
        >
          <Link href="/" className="hover:text-brand-green transition-colors">
            Accueil
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
          <Link href="/immobilier" className="hover:text-brand-green transition-colors">
            Immobilier Madagascar
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
          <Link href={`/immobilier/${txSlug}`} className="hover:text-brand-green transition-colors">
            {txLabel}
          </Link>
          {categoryInfo && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
              <Link
                href={`/immobilier/${txSlug}/${categoryInfo.slug}`}
                className="hover:text-brand-green transition-colors"
              >
                {categoryInfo.plural}
              </Link>
            </>
          )}
          {locationMatch && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
              <Link href={hubHref} className="hover:text-brand-green transition-colors font-semibold text-zinc-700 dark:text-zinc-200">
                {locationMatch.name}
              </Link>
            </>
          )}
        </nav>

        {/* Related properties grid */}
        {filteredRelated.length > 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white tracking-tight flex items-center gap-2">
                  <MapPin className="h-4.5 w-4.5 text-brand-green shrink-0" />
                  <span>
                    Annonces similaires en {txLabel.toLowerCase()} à {placeName}
                  </span>
                </h2>
                <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Comparez d’autres biens vérifiés dans le même secteur sur TranoGasy.
                </p>
              </div>
              <Link
                href={hubHref}
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 px-4 py-2 text-xs font-bold hover:opacity-90 transition-opacity"
              >
                <span>Tout voir à {placeName}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {filteredRelated.map((item) => (
                <PropertyCard key={item._id} property={item} />
              ))}
            </div>
          </div>
        )}

        {/* Quick cross-links for this location */}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <Link
            href={hubHref}
            className="rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-brand-green hover:text-brand-green transition-colors"
          >
            {txLabel} {categoryInfo ? categoryInfo.singular : 'immobilier'} à {placeName}
          </Link>
          {locationMatch && (
            <Link
              href={`/immobilier/${txSlug}/${locationMatch.slug}`}
              className="rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-brand-green hover:text-brand-green transition-colors"
            >
              Tous les biens à {locationMatch.name}
            </Link>
          )}
          <Link
            href="/immobilier/location/antananarivo"
            className="rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-brand-green hover:text-brand-green transition-colors"
          >
            Location Antananarivo
          </Link>
          <Link
            href="/search"
            className="rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-brand-green hover:text-brand-green transition-colors"
          >
            Rechercher sur la carte
          </Link>
        </div>
      </div>
    </section>
  );
}
