import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import SearchEngineShell, {
  SearchSeoContext,
} from '@/components/search/SearchEngineShell';
import { DEFAULT_MARKET_SLUG } from '@/lib/markets';
import { HOUSE_TYPE_VALUES, HouseType } from '@/lib/propertyTypes';
import {
  ParsedImmobilierRoute,
  SEO_CATEGORY_INFO,
  SEO_LOCATIONS,
  SEO_LOCATION_MAP,
  SITE_LOCALE,
  SITE_NAME,
  SITE_URL,
  SeoPropertySummary,
  buildItemListJsonLd,
  fetchServerMapIndex,
  fetchServerProperties,
  formatAriary,
  getEffectivePropertyPrice,
  parseImmobilierSlug,
  safeJsonLd,
  truncateSeoText,
} from '@/lib/seo';

export const revalidate = 1800; // ISR 30 minutes (aligned with scraper cadence)

const PAGE_SIZE = 20;

function computePriceMetrics(properties: SeoPropertySummary[]) {
  const prices = properties
    .map((p) => getEffectivePropertyPrice(p).amount)
    .filter((v): v is number => typeof v === 'number' && v > 0);

  if (prices.length === 0) {
    return { avg: null, min: null, max: null };
  }
  const sum = prices.reduce((acc, n) => acc + n, 0);
  return {
    avg: Math.round(sum / prices.length),
    min: Math.min(...prices),
    max: Math.max(...prices),
  };
}

function buildRouteCopy(
  parsed: ParsedImmobilierRoute,
  total: number,
  metrics: { avg: number | null; min: number | null; max: number | null },
) {
  const isSale = parsed.transaction === 'vente';
  const txVerb = isSale ? 'à vendre' : 'à louer';
  const txTitle = isSale ? 'Vente' : 'Location';
  const catInfo = parsed.category ? SEO_CATEGORY_INFO[parsed.category] : null;
  const loc = parsed.location;
  const placeDisplay = loc
    ? loc.parentCity !== loc.name
      ? `${loc.name}, ${loc.parentCity}`
      : loc.name
    : 'Madagascar';
  const shortPlace = loc ? loc.name : 'Madagascar';

  const heading = catInfo
    ? `${txTitle} ${catInfo.singular} à ${placeDisplay}`
    : loc
    ? `${txTitle} immobilière à ${placeDisplay}`
    : isSale
    ? 'Biens immobiliers à vendre à Madagascar'
    : 'Location immobilière à Madagascar (Trano Ahofa)';

  const seoTitle = catInfo
    ? `${txTitle} ${catInfo.singular} ${shortPlace}${total > 0 ? ` (${total} annonces)` : ''}`
    : loc
    ? `${txTitle} ${shortPlace}${!isSale ? ' — Trano Ahofa' : ' — Immobilier'}${total > 0 ? ` (${total} annonces)` : ''}`
    : isSale
    ? `Vente immobilière Madagascar : Maisons, Villas & Appartements${total > 0 ? ` (${total})` : ''}`
    : `Location immobilière Madagascar & Antananarivo : Trano Ahofa${total > 0 ? ` (${total})` : ''}`;

  const priceHint = metrics.min
    ? ` Dès ${formatAriary(metrics.min)}${isSale ? '' : '/mois'}${metrics.avg ? ` (moyenne ${formatAriary(metrics.avg)}${isSale ? '' : '/mois'})` : ''}.`
    : '';

  const leadSubject = catInfo
    ? isSale
      ? catInfo.saleLead
      : catInfo.rentLead
    : isSale
    ? 'maisons, appartements, villas, bureaux et locaux commerciaux à vendre'
    : 'maisons, appartements, studios, villas, bureaux et tsena à louer (trano ahofa)';

  const metaDescription = truncateSeoText(
    `${total > 0 ? `${total} annonces vérifiées : ` : 'Découvrez nos '}${leadSubject} à ${placeDisplay}.${priceHint} Photos vérifiées, carte interactive et contact direct sur TranoGasy.`,
    158,
  );

  const introParagraph = loc
    ? `Vous recherchez ${catInfo ? `${catInfo.singular.toLowerCase()} ${txVerb}` : `un logement ${txVerb}`} à ${placeDisplay} (${loc.zoneLabel}) ? TranoGasy rassemble ${total > 0 ? `${total.toLocaleString('fr-FR')} annonces vérifiées` : 'les meilleures offres immobilières'} (${loc.malagasyNote}) avec photos réelles, équipements détaillés (JIRAMA, eau, accès voiture/moto, parking) et contact direct propriétaire.`
    : `Explorez ${total > 0 ? `${total.toLocaleString('fr-FR')} annonces vérifiées de ` : ''}${leadSubject} à Antananarivo et partout à Madagascar. Comparez les prix en Ariary, filtrez par équipements essentiels et localisez chaque bien sur la carte interactive TranoGasy.`;

  const marketSubtitleParts: string[] = [];
  if (metrics.min) {
    marketSubtitleParts.push(`Dès ${formatAriary(metrics.min)}${isSale ? '' : '/mois'}`);
  }
  if (metrics.avg) {
    marketSubtitleParts.push(
      `${isSale ? 'Prix moyen' : 'Loyer moyen'} ${formatAriary(metrics.avg)}${isSale ? '' : '/mois'}`,
    );
  }
  if (loc) {
    marketSubtitleParts.push(loc.zoneLabel);
  }
  const marketSubtitle =
    marketSubtitleParts.length > 0
      ? marketSubtitleParts.join(' · ')
      : 'Annonces vérifiées en temps réel · Photos réelles & contact direct';

  const faqs = [
    {
      question: `Combien coûte ${catInfo ? `un(e) ${catInfo.singular.toLowerCase()} ${txVerb}` : `une ${txTitle.toLowerCase()} immobilière`} à ${shortPlace} ?`,
      answer: metrics.avg
        ? `Sur la base des annonces actives sur TranoGasy à ${placeDisplay}, le budget moyen observé est d’environ ${formatAriary(metrics.avg)}${isSale ? '' : ' par mois'}, avec des opportunités accessibles dès ${formatAriary(metrics.min)}${isSale ? '' : '/mois'}${metrics.max && metrics.max !== metrics.min ? ` jusqu’à ${formatAriary(metrics.max)}${isSale ? '' : '/mois'}` : ''}. Les tarifs varient selon le nombre de pièces, l’accès voiture et les équipements.`
        : `Les prix à ${placeDisplay} varient selon le type de bien, la surface, l’accès voiture/moto et les commodités (eau & électricité JIRAMA, parking, sécurité). Consultez les annonces ci-dessus ou utilisez la carte interactive pour comparer les budgets en Ariary.`,
    },
    {
      question: `Comment visiter et contacter le propriétaire d’un bien à ${shortPlace} sur TranoGasy ?`,
      answer: `Ouvrez la fiche de l’annonce qui vous intéresse pour consulter les photos, le quartier exact, les équipements et les conditions éventuelles (caution, droit de visite), puis cliquez sur « Voir le contact » pour appeler ou envoyer un SMS directement au propriétaire ou à l’annonceur.`,
    },
    {
      question: `Quels critères vérifier avant de ${isSale ? 'acheter' : 'louer'} à ${shortPlace} ?`,
      answer: `À ${placeDisplay}, vérifiez systématiquement l’alimentation en électricité et eau JIRAMA (compteur individuel ou divisionnaire, présence de citerne ou surpresseur), l’accessibilité (accès voiture, moto, parking), la sécurité (cour clôturée, gardiennage) et la proximité des axes de transport.`,
    },
    {
      question: `Existe-t-il d’autres biens similaires autour de ${shortPlace} ?`,
      answer: loc
        ? `Oui ! En complément de ${loc.name}, vous pouvez également explorer les secteurs voisins tels que ${loc.nearbySlugs
            .map((s) => SEO_LOCATION_MAP[s]?.name)
            .filter(Boolean)
            .slice(0, 4)
            .join(', ')} directement depuis nos raccourcis de quartiers ci-dessous ou via la carte interactive.`
        : `Oui, TranoGasy couvre l’ensemble des fokontany d’Antananarivo (Ambohipo, Itaosy, 67ha, Ivandry, Ambatobe, Ankorondrano, Nanisana, Ambohibao, Talatamaty…) ainsi que Toamasina, Antsirabe, Mahajanga et Nosy Be.`,
    },
  ];

  return {
    heading,
    seoTitle,
    metaDescription,
    introParagraph,
    marketSubtitle,
    placeDisplay,
    shortPlace,
    txTitle,
    txVerb,
    catInfo,
    faqs,
  };
}

function buildPageHref(basePath: string, page: number): string {
  return page > 1 ? `${basePath}?page=${page}` : basePath;
}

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

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<{ page?: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const sp = await searchParams;
  const parsed = parseImmobilierSlug(slug);
  if (!parsed) {
    return {
      title: 'Page introuvable',
      robots: { index: false, follow: true },
    };
  }

  const pageNum = Math.max(1, parseInt(sp?.page || '1', 10) || 1);
  const queryLocation = parsed.location ? parsed.location.query : undefined;

  const result = await fetchServerProperties({
    page: pageNum,
    limit: PAGE_SIZE,
    type: parsed.transaction === 'vente' ? 'sale' : 'rent',
    houseType: parsed.category || 'all',
    q: queryLocation,
    revalidateSeconds: 1800,
  });

  const metrics = computePriceMetrics(result.properties);
  const copy = buildRouteCopy(parsed, result.total, metrics);
  const pageSuffix = pageNum > 1 ? ` — Page ${pageNum}` : '';
  const canonicalUrl = `${SITE_URL}${buildPageHref(parsed.canonicalPath, pageNum)}`;

  // Protect index quality: never index empty deep combinations or out-of-range pagination
  const shouldIndex = result.total > 0 && pageNum <= result.totalPages;

  const firstListingImage = result.properties
    .flatMap((p) => (Array.isArray(p.images) ? p.images : []))
    .map((img) => (typeof img === 'string' ? img : img?.src || ''))
    .find((src) => src.startsWith('https://'));
  const ogImageUrl = firstListingImage || `${SITE_URL}/opengraph-image`;

  return {
    title: `${copy.seoTitle}${pageSuffix}`,
    description: copy.metaDescription,
    alternates: {
      canonical: canonicalUrl,
    },
    robots: shouldIndex
      ? { index: true, follow: true }
      : { index: false, follow: true },
    openGraph: {
      type: 'website',
      locale: SITE_LOCALE,
      siteName: SITE_NAME,
      url: canonicalUrl,
      title: `${copy.heading}${pageSuffix} | ${SITE_NAME}`,
      description: copy.metaDescription,
      images: [
        {
          url: ogImageUrl,
          alt: `${copy.heading} — ${SITE_NAME}`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${copy.heading}${pageSuffix} | ${SITE_NAME}`,
      description: copy.metaDescription,
      images: [ogImageUrl],
    },
  };
}

export default async function ImmobilierProgrammaticPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const parsed = parseImmobilierSlug(slug);

  if (!parsed) {
    notFound();
  }

  const pageNum = Math.max(1, parseInt(sp?.page || '1', 10) || 1);
  const apiType = parsed.transaction === 'vente' ? 'sale' : 'rent';
  const queryLocation = parsed.location ? parsed.location.query : undefined;

  // Fetch both the full interactive search catalog snapshot AND the paginated route results in parallel
  const [initialSnapshot, result] = await Promise.all([
    fetchServerMapIndex(DEFAULT_MARKET_SLUG, 60),
    fetchServerProperties({
      page: pageNum,
      limit: PAGE_SIZE,
      type: apiType,
      houseType: parsed.category || 'all',
      q: queryLocation,
      revalidateSeconds: 1800,
    }),
  ]);

  const metrics = computePriceMetrics(result.properties);
  const copy = buildRouteCopy(parsed, result.total, metrics);
  const canonicalUrl = `${SITE_URL}${buildPageHref(parsed.canonicalPath, pageNum)}`;

  // Pre-filter the real interactive SearchEngineShell to match this exact SEO route
  const isSpecificQuartier = Boolean(
    parsed.location && parsed.location.slug !== 'antananarivo',
  );
  const firstWithCoords = result.properties.find(
    (p) =>
      typeof p.coords?.lat === 'number' &&
      typeof p.coords?.lng === 'number' &&
      p.coords.lat !== 0 &&
      p.coords.lng !== 0,
  );

  const initialCenter =
    isSpecificQuartier &&
    typeof firstWithCoords?.coords?.lat === 'number' &&
    typeof firstWithCoords?.coords?.lng === 'number'
      ? {
          lat: firstWithCoords.coords.lat,
          lng: firstWithCoords.coords.lng,
        }
      : null;

  const seoContext: SearchSeoContext = {
    routeKey: parsed.canonicalPath,
    heading: copy.heading,
    subtitle: copy.marketSubtitle,
    initialFilters: {
      type: apiType,
      houseType: parsed.category || 'all',
      query: isSpecificQuartier && parsed.location ? parsed.location.query : '',
    },
    initialCenter,
    initialZoom: initialCenter ? 14 : null,
  };

  // Build Breadcrumbs for JSON-LD and subtle editorial footer trail
  const breadcrumbs: Array<{ name: string; href: string }> = [
    { name: 'Accueil', href: '/' },
    { name: 'Immobilier', href: '/immobilier' },
    { name: copy.txTitle, href: `/immobilier/${parsed.transaction}` },
  ];
  if (parsed.category) {
    breadcrumbs.push({
      name: SEO_CATEGORY_INFO[parsed.category].plural,
      href: `/immobilier/${parsed.transaction}/${parsed.category}`,
    });
  }
  if (parsed.location) {
    breadcrumbs.push({
      name: parsed.location.name,
      href: parsed.canonicalPath,
    });
  }

  const nearbyLocations = parsed.location
    ? parsed.location.nearbySlugs
        .map((s) => SEO_LOCATION_MAP[s])
        .filter((l): l is NonNullable<typeof l> => Boolean(l))
    : SEO_LOCATIONS.slice(0, 14);

  const pageJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: copy.heading,
        description: copy.metaDescription,
        url: canonicalUrl,
        inLanguage: 'fr-MG',
      },
      ...(result.properties.length > 0
        ? [buildItemListJsonLd(result.properties, copy.heading, canonicalUrl)]
        : []),
      {
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbs.map((crumb, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: crumb.name,
          item: `${SITE_URL}${crumb.href === '/' ? '' : crumb.href}`,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: copy.faqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      },
    ],
  };

  // Quiet, borderless editorial SEO footer rendered below the interactive search results
  // (100% visible, Google-compliant, zero boxed chrome cluttering the search experience)
  const editorialSeoFooter = (
    <footer className="border-t border-zinc-200/70 dark:border-zinc-800/80 pt-10 sm:pt-12 space-y-10 font-outfit">
      {/* Subtle Breadcrumb Trail */}
      <nav
        aria-label="Fil d'Ariane"
        className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-400 dark:text-zinc-500"
      >
        {breadcrumbs.map((crumb, idx) => {
          const isLast = idx === breadcrumbs.length - 1;
          return (
            <span key={crumb.href} className="inline-flex items-center gap-1.5">
              {idx > 0 && <ChevronRight className="h-3 w-3 shrink-0 opacity-60" />}
              {isLast ? (
                <span className="font-medium text-zinc-600 dark:text-zinc-300">
                  {crumb.name}
                </span>
              ) : (
                <Link
                  href={crumb.href}
                  className="hover:text-zinc-900 dark:hover:text-white transition-colors"
                >
                  {crumb.name}
                </Link>
              )}
            </span>
          );
        })}
      </nav>

      {/* Borderless 2-Column Editorial Guide + Internal Discovery Links */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
        {/* Left: Local Market Context & Minimalist FAQ */}
        <div className="lg:col-span-7 space-y-8">
          <div className="space-y-3">
            <h2 className="text-lg sm:text-xl font-semibold text-zinc-900 dark:text-white tracking-tight">
              Marché immobilier · {copy.heading}
            </h2>
            <p className="text-sm font-light text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {copy.introParagraph}
            </p>
            {parsed.location && parsed.location.highlights.length > 0 && (
              <ul className="pt-1 space-y-2 text-sm font-light text-zinc-600 dark:text-zinc-400">
                {parsed.location.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="mt-2 h-1.5 w-1.5 rounded-full bg-brand-green shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Hairline-Divided FAQ Disclosures (zero boxes) */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white tracking-tight pb-1">
              Questions fréquentes
            </h3>
            <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
              {copy.faqs.map((faq) => (
                <details key={faq.question} className="group py-3.5">
                  <summary className="cursor-pointer list-none font-medium text-sm text-zinc-800 dark:text-zinc-200 flex items-center justify-between gap-4 hover:text-brand-green transition-colors">
                    <span>{faq.question}</span>
                    <span className="text-zinc-400 group-open:rotate-45 transition-transform text-base leading-none shrink-0">
                      +
                    </span>
                  </summary>
                  <p className="mt-2.5 text-sm font-light text-zinc-500 dark:text-zinc-400 leading-relaxed pr-6">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Clean Typographic Internal Links (Airbnb / Zillow footer style) */}
        <aside className="lg:col-span-5 space-y-8">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white tracking-tight">
              {parsed.location
                ? `Explorer autour de ${parsed.location.name}`
                : 'Quartiers populaires à Antananarivo'}
            </h2>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm font-light">
              {nearbyLocations.map((loc) => {
                const href = parsed.category
                  ? `/immobilier/${parsed.transaction}/${parsed.category}/${loc.slug}`
                  : `/immobilier/${parsed.transaction}/${loc.slug}`;
                return (
                  <Link
                    key={loc.slug}
                    href={href}
                    className="text-zinc-600 dark:text-zinc-400 hover:text-brand-green transition-colors truncate"
                  >
                    {copy.txTitle}{' '}
                    {parsed.category
                      ? `${SEO_CATEGORY_INFO[parsed.category].singular.toLowerCase()} `
                      : ''}
                    {loc.name}
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 pt-6 border-t border-zinc-200/60 dark:border-zinc-800/70">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white tracking-tight">
              Types de biens à {copy.shortPlace}
            </h3>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm font-light">
              {HOUSE_TYPE_VALUES.map((ht: HouseType) => {
                const href = parsed.location
                  ? `/immobilier/${parsed.transaction}/${ht}/${parsed.location.slug}`
                  : `/immobilier/${parsed.transaction}/${ht}`;
                return (
                  <Link
                    key={ht}
                    href={href}
                    className={`transition-colors truncate ${
                      parsed.category === ht
                        ? 'font-medium text-brand-green'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-brand-green'
                    }`}
                  >
                    {copy.txTitle} {SEO_CATEGORY_INFO[ht].singular}
                  </Link>
                );
              })}
              <Link
                href={
                  parsed.location
                    ? `/immobilier/${parsed.transaction === 'vente' ? 'location' : 'vente'}${parsed.category ? `/${parsed.category}` : ''}/${parsed.location.slug}`
                    : `/immobilier/${parsed.transaction === 'vente' ? 'location' : 'vente'}${parsed.category ? `/${parsed.category}` : ''}`
                }
                className="text-zinc-600 dark:text-zinc-400 hover:text-brand-green transition-colors truncate"
              >
                Voir en {parsed.transaction === 'vente' ? 'location' : 'vente'}
              </Link>
            </div>
          </div>

          {/* Subtle Crawlable Pagination Links for Search Bots */}
          {result.totalPages > 1 && (
            <nav
              aria-label="Pagination des annonces"
              className="flex items-center gap-4 pt-6 border-t border-zinc-200/60 dark:border-zinc-800/70 text-xs text-zinc-500 dark:text-zinc-400"
            >
              {pageNum > 1 && (
                <Link
                  href={buildPageHref(parsed.canonicalPath, pageNum - 1)}
                  rel="prev"
                  className="hover:text-zinc-900 dark:hover:text-white underline underline-offset-4 transition-colors"
                >
                  Page précédente
                </Link>
              )}
              <span>
                Page {pageNum} / {result.totalPages}
              </span>
              {pageNum < result.totalPages && (
                <Link
                  href={buildPageHref(parsed.canonicalPath, pageNum + 1)}
                  rel="next"
                  className="hover:text-zinc-900 dark:hover:text-white underline underline-offset-4 transition-colors"
                >
                  Page suivante
                </Link>
              )}
            </nav>
          )}
        </aside>
      </div>
    </footer>
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(pageJsonLd) }}
      />
      <Suspense fallback={<SearchBootFallback />}>
        <SearchEngineShell
          initialSnapshot={initialSnapshot}
          seoContext={seoContext}
          footerSlot={editorialSeoFooter}
        />
      </Suspense>
    </>
  );
}
