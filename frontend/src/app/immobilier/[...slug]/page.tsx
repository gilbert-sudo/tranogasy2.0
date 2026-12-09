import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Compass,
  HelpCircle,
  MapPin,
  Sparkles,
} from 'lucide-react';
import Header from '@/components/Header';
import PropertyCard from '@/components/PropertyCard';
import SeoDirectoryFooter from '@/components/seo/SeoDirectoryFooter';
import { HOUSE_TYPE_VALUES, HouseType, PROPERTY_TYPE_MAP } from '@/lib/propertyTypes';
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
    placeDisplay,
    shortPlace,
    txTitle,
    txVerb,
    catInfo,
    faqs,
  };
}

function buildSearchMapHref(parsed: ParsedImmobilierRoute): string {
  const sp = new URLSearchParams();
  sp.set('type', parsed.transaction === 'vente' ? 'sale' : 'rent');
  if (parsed.category) {
    sp.set('category', PROPERTY_TYPE_MAP[parsed.category].urlParam);
  }
  if (parsed.location) {
    sp.set('q', parsed.location.name);
  }
  return `/search?${sp.toString()}`;
}

function buildPageHref(basePath: string, page: number): string {
  return page > 1 ? `${basePath}?page=${page}` : basePath;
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

  const result = await fetchServerProperties({
    page: pageNum,
    limit: PAGE_SIZE,
    type: apiType,
    houseType: parsed.category || 'all',
    q: queryLocation,
    revalidateSeconds: 1800,
  });

  // If a deep combination has 0 matches right now, load fallback nearby listings for user helpfulness
  let fallbackProperties: SeoPropertySummary[] = [];
  if (result.properties.length === 0) {
    const broader = await fetchServerProperties({
      page: 1,
      limit: 8,
      type: apiType,
      q: parsed.location ? parsed.location.query : undefined,
      revalidateSeconds: 1800,
    });
    fallbackProperties = broader.properties;
    if (fallbackProperties.length === 0) {
      const broadest = await fetchServerProperties({
        page: 1,
        limit: 8,
        type: apiType,
        revalidateSeconds: 1800,
      });
      fallbackProperties = broadest.properties;
    }
  }

  const metrics = computePriceMetrics(result.properties);
  const copy = buildRouteCopy(parsed, result.total, metrics);
  const canonicalUrl = `${SITE_URL}${buildPageHref(parsed.canonicalPath, pageNum)}`;
  const searchMapHref = buildSearchMapHref(parsed);

  // Build Breadcrumbs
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
    : SEO_LOCATIONS.slice(0, 16);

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

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(pageJsonLd) }}
      />
      <Header />

      <div className="mx-auto w-full max-w-[2000px] px-4 sm:px-6 md:px-8 lg:px-28 xl:px-32 2xl:px-36 py-6 sm:py-8 space-y-8">
        {/* Crawlable Breadcrumb Navigation */}
        <nav
          aria-label="Fil d'Ariane"
          className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400"
        >
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <span key={crumb.href} className="inline-flex items-center gap-1.5">
                {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-zinc-400 shrink-0" />}
                {isLast ? (
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                    {crumb.name}
                  </span>
                ) : (
                  <Link href={crumb.href} className="hover:text-brand-green transition-colors">
                    {crumb.name}
                  </Link>
                )}
              </span>
            );
          })}
        </nav>

        {/* Hero & Live Market Insights */}
        <section className="rounded-3xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-8 shadow-xs space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-2.5 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-brand-green/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-brand-green">
                  {copy.txTitle} • {parsed.location ? parsed.location.zoneLabel : 'Madagascar'}
                </span>
                {result.total > 0 && (
                  <span className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-3 py-1 text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                    {result.total.toLocaleString('fr-FR')} bien{result.total > 1 ? 's' : ''} disponible{result.total > 1 ? 's' : ''}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-white leading-tight">
                {copy.heading}
              </h1>

              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {copy.introParagraph}
              </p>
            </div>

            <div className="flex flex-wrap lg:flex-col gap-2.5 shrink-0">
              <Link
                href={searchMapHref}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 px-5 py-2.5 text-xs sm:text-sm font-bold shadow-sm hover:opacity-90 transition-opacity"
              >
                <Compass className="h-4 w-4 text-brand-green" />
                <span>Voir sur la carte interactive</span>
              </Link>
              <Link
                href="/create-listing"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 text-zinc-800 dark:text-zinc-100 px-5 py-2.5 text-xs sm:text-sm font-bold hover:border-brand-green transition-colors"
              >
                <Sparkles className="h-4 w-4 text-brand-green" />
                <span>Publier un bien à {copy.shortPlace}</span>
              </Link>
            </div>
          </div>

          {/* Live Market Stats Strip */}
          {metrics.avg && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/60 dark:border-zinc-700/60 p-3.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                  Offres actives
                </p>
                <p className="mt-1 text-lg sm:text-xl font-black text-zinc-900 dark:text-white">
                  {result.total.toLocaleString('fr-FR')}
                </p>
              </div>
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/60 dark:border-zinc-700/60 p-3.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                  {parsed.transaction === 'vente' ? 'Prix moyen' : 'Loyer moyen'}
                </p>
                <p className="mt-1 text-lg sm:text-xl font-black text-brand-green">
                  {formatAriary(metrics.avg)}
                </p>
              </div>
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/60 dark:border-zinc-700/60 p-3.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                  À partir de
                </p>
                <p className="mt-1 text-lg sm:text-xl font-black text-zinc-900 dark:text-white">
                  {formatAriary(metrics.min)}
                </p>
              </div>
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/60 dark:border-zinc-700/60 p-3.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                  Zone couverte
                </p>
                <p className="mt-1 text-sm sm:text-base font-bold text-zinc-900 dark:text-white truncate">
                  {copy.placeDisplay}
                </p>
              </div>
            </div>
          )}

          {/* Crawlable Transaction & Category Filter Links */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
            {/* Transaction Switch */}
            <div className="inline-flex items-center rounded-full bg-zinc-100 dark:bg-zinc-800 p-1 mr-2">
              {(['location', 'vente'] as const).map((tx) => {
                const isActive = parsed.transaction === tx;
                const href = parsed.category && parsed.location
                  ? `/immobilier/${tx}/${parsed.category}/${parsed.location.slug}`
                  : parsed.category
                  ? `/immobilier/${tx}/${parsed.category}`
                  : parsed.location
                  ? `/immobilier/${tx}/${parsed.location.slug}`
                  : `/immobilier/${tx}`;
                return (
                  <Link
                    key={tx}
                    href={href}
                    className={`rounded-full px-3.5 py-1 text-xs font-bold transition-colors ${
                      isActive
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-2xs'
                        : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    {tx === 'location' ? 'Location' : 'Vente'}
                  </Link>
                );
              })}
            </div>

            {/* Category Links */}
            <Link
              href={
                parsed.location
                  ? `/immobilier/${parsed.transaction}/${parsed.location.slug}`
                  : `/immobilier/${parsed.transaction}`
              }
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold border transition-colors ${
                !parsed.category
                  ? 'border-brand-green bg-brand-green text-white'
                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-brand-green'
              }`}
            >
              Tous les biens
            </Link>

            {HOUSE_TYPE_VALUES.map((ht: HouseType) => {
              const isActive = parsed.category === ht;
              const href = parsed.location
                ? `/immobilier/${parsed.transaction}/${ht}/${parsed.location.slug}`
                : `/immobilier/${parsed.transaction}/${ht}`;
              return (
                <Link
                  key={ht}
                  href={href}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold border transition-colors ${
                    isActive
                      ? 'border-brand-green bg-brand-green text-white'
                      : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-brand-green'
                  }`}
                >
                  {SEO_CATEGORY_INFO[ht].singular}
                </Link>
              );
            })}
          </div>
        </section>

        {/* Property Listing Grid */}
        {result.properties.length > 0 ? (
          <section className="space-y-6">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {result.properties.map((property, idx) => (
                <PropertyCard
                  key={property._id}
                  property={property}
                  priority={idx < 4}
                />
              ))}
            </div>

            {/* Crawlable Pagination */}
            {result.totalPages > 1 && (
              <nav
                aria-label="Pagination des annonces"
                className="flex items-center justify-center gap-3 pt-4"
              >
                {pageNum > 1 ? (
                  <Link
                    href={buildPageHref(parsed.canonicalPath, pageNum - 1)}
                    rel="prev"
                    className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-100 hover:border-brand-green transition-colors"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Précédent
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/60 dark:border-zinc-800 px-4 py-2 text-xs sm:text-sm font-bold text-zinc-400 cursor-not-allowed">
                    <ArrowLeft className="h-4 w-4" />
                    Précédent
                  </span>
                )}

                <span className="text-xs sm:text-sm font-semibold text-zinc-600 dark:text-zinc-400">
                  Page {pageNum} sur {result.totalPages}
                </span>

                {pageNum < result.totalPages ? (
                  <Link
                    href={buildPageHref(parsed.canonicalPath, pageNum + 1)}
                    rel="next"
                    className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 px-4 py-2 text-xs sm:text-sm font-bold hover:opacity-90 transition-opacity"
                  >
                    Suivant
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/60 dark:border-zinc-800 px-4 py-2 text-xs sm:text-sm font-bold text-zinc-400 cursor-not-allowed">
                    Suivant
                    <ArrowRight className="h-4 w-4" />
                  </span>
                )}
              </nav>
            )}
          </section>
        ) : (
          <section className="space-y-6">
            <div className="rounded-3xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center space-y-3">
              <p className="text-lg font-extrabold text-zinc-900 dark:text-white">
                Aucune annonce exacte trouvée pour cette sélection pour le moment
              </p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-xl mx-auto">
                De nouvelles propriétés sont ajoutées chaque jour sur TranoGasy. Découvrez les biens
                disponibles à proximité ou élargissez votre rayon sur la carte interactive.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Link
                  href={searchMapHref}
                  className="inline-flex items-center gap-2 rounded-full bg-brand-green text-white px-5 py-2.5 text-xs sm:text-sm font-bold"
                >
                  Ouvrir la carte interactive
                </Link>
                <Link
                  href={`/immobilier/${parsed.transaction}`}
                  className="inline-flex items-center gap-2 rounded-full border border-zinc-200 dark:border-zinc-700 px-5 py-2.5 text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-100"
                >
                  Toutes les {parsed.transaction === 'vente' ? 'ventes' : 'locations'}
                </Link>
              </div>
            </div>

            {fallbackProperties.length > 0 && (
              <div className="space-y-4">
                <h2 className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white">
                  Autres biens qui pourraient vous intéresser
                </h2>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {fallbackProperties.map((prop) => (
                    <PropertyCard key={prop._id} property={prop} />
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Localized Market Guide + Nearby Neighborhood Internal Linking */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Editorial highlights */}
          <div className="lg:col-span-2 rounded-3xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
            <h2 className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
              Vivre et {parsed.transaction === 'vente' ? 'investir' : 'louer'} à {copy.placeDisplay}
            </h2>
            {parsed.location ? (
              <ul className="space-y-2.5 text-sm text-zinc-600 dark:text-zinc-400">
                {parsed.location.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-2 w-2 rounded-full bg-brand-green shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                TranoGasy regroupe les meilleures offres immobilières vérifiées à Antananarivo et
                dans les principales villes de Madagascar. Chaque fiche met en avant la localisation
                par fokontany, le loyer ou prix transparent en Ariary, la surface, ainsi que les
                équipements indispensables (JIRAMA, eau, accès voiture/moto, parking, cour clôturée).
              </p>
            )}

            {/* Dynamic FAQ Accordion */}
            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
              <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-white">
                <HelpCircle className="h-4 w-4 text-brand-green" />
                Questions fréquentes — {copy.heading}
              </h3>
              <div className="space-y-2.5">
                {copy.faqs.map((faq) => (
                  <details
                    key={faq.question}
                    className="group rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-3.5"
                  >
                    <summary className="cursor-pointer list-none font-bold text-xs sm:text-sm text-zinc-900 dark:text-white flex items-center justify-between gap-2">
                      <span>{faq.question}</span>
                      <span className="text-brand-green font-bold group-open:rotate-45 transition-transform">
                        +
                      </span>
                    </summary>
                    <p className="mt-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {faq.answer}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </div>

          {/* Nearby Neighborhoods & Cross-Links Sidebar */}
          <aside className="rounded-3xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5">
            <div className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-zinc-900 dark:text-white">
                <MapPin className="h-4 w-4 text-brand-green" />
                {parsed.location ? `Quartiers proches de ${parsed.location.name}` : 'Quartiers populaires'}
              </h2>
              <div className="flex flex-wrap gap-2">
                {nearbyLocations.map((loc) => {
                  const href = parsed.category
                    ? `/immobilier/${parsed.transaction}/${parsed.category}/${loc.slug}`
                    : `/immobilier/${parsed.transaction}/${loc.slug}`;
                  return (
                    <Link
                      key={loc.slug}
                      href={href}
                      className="rounded-full border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 px-3 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-brand-green hover:text-brand-green transition-colors"
                    >
                      {copy.txTitle} {parsed.category ? SEO_CATEGORY_INFO[parsed.category].singular.toLowerCase() + ' ' : ''}{loc.name}
                    </Link>
                  );
                })}
              </div>
            </div>

            {parsed.location && (
              <div className="space-y-3 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                  Types de biens à {parsed.location.name}
                </h3>
                <ul className="space-y-2 text-xs sm:text-sm">
                  {HOUSE_TYPE_VALUES.map((ht) => (
                    <li key={ht}>
                      <Link
                        href={`/immobilier/${parsed.transaction}/${ht}/${parsed.location!.slug}`}
                        className="text-zinc-600 dark:text-zinc-400 hover:text-brand-green transition-colors flex items-center justify-between"
                      >
                        <span>
                          {copy.txTitle} {SEO_CATEGORY_INFO[ht].singular} à {parsed.location!.name}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </section>
      </div>

      <SeoDirectoryFooter showFaq={false} />
    </div>
  );
}
