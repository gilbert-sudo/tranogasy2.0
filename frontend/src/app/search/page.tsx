import React, { Suspense } from 'react';
import { Metadata } from 'next';
import SearchEngineShell from '@/components/search/SearchEngineShell';
import { DEFAULT_MARKET_SLUG } from '@/lib/markets';
import {
  SITE_LOCALE,
  SITE_NAME,
  SITE_URL,
  fetchServerMapIndex,
} from '@/lib/seo';

export const revalidate = 60; // ISR 60s — instant server-hydrated map catalog on Web

export const metadata: Metadata = {
  title: 'Recherche & Carte Interactive Immobilière à Antananarivo',
  description:
    'Explorez en temps réel les maisons, appartements, villas, bureaux et tsena récents à louer ou à vendre à Antananarivo sur la carte interactive TranoGasy.',
  alternates: {
    canonical: `${SITE_URL}/search`,
  },
  openGraph: {
    type: 'website',
    locale: SITE_LOCALE,
    siteName: SITE_NAME,
    url: `${SITE_URL}/search`,
    title: 'Recherche & Carte Interactive Immobilière — Antananarivo | TranoGasy',
    description:
      'Filtrez par quartier d’Antananarivo, budget en Ariary, nombre de pièces, accès voiture, JIRAMA et rayon géographique sur notre carte interactive.',
    images: [
      {
        url: `${SITE_URL}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: 'TranoGasy — Carte Interactive Immobilière Antananarivo',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Recherche & Carte Interactive Immobilière — Antananarivo | TranoGasy',
    description:
      'Explorez les propriétés récentes à louer et à vendre à Antananarivo sur la carte interactive TranoGasy.',
    images: [`${SITE_URL}/opengraph-image`],
  },
};

function SearchLoadingFallback() {
  return (
    <div className="w-full h-[100dvh] -mb-16 md:-mb-24 lg:-mb-8 bg-zinc-50 dark:bg-zinc-950 flex flex-col items-center justify-center p-6 select-none">
      <div className="relative flex items-center justify-center mb-5">
        <span className="w-20 h-20 rounded-full bg-brand-green/20 animate-radar-wave absolute" />
        <div className="w-14 h-14 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 flex items-center justify-center shadow-2xl">
          <span className="w-3.5 h-3.5 rounded-full bg-brand-green animate-ping" />
        </div>
      </div>
      <p className="font-outfit font-light text-sm sm:text-base text-zinc-600 dark:text-zinc-400 tracking-wide">
        Initialisation du moteur spatial TranoGasy…
      </p>
    </div>
  );
}

export default async function SearchPage() {
  const initialSnapshot = await fetchServerMapIndex(DEFAULT_MARKET_SLUG, 60);

  return (
    <>
      <h1 className="sr-only">
        Recherche immobilière et carte interactive à Antananarivo — TranoGasy
      </h1>
      <Suspense fallback={<SearchLoadingFallback />}>
        <SearchEngineShell initialSnapshot={initialSnapshot} />
      </Suspense>
    </>
  );
}

