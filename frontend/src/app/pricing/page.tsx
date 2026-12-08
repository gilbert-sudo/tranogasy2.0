import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import PricingExperience from '@/components/pricing/PricingExperience';
import {
  PRICING_PAGE_TITLE,
  PRICING_PAGE_DESCRIPTION,
  PRICING_LOADING_TEXT,
} from '@/components/pricing/pricingMeta';
import { TIME_SUBSCRIPTION_PLANS } from '@/lib/platform';
import { SITE_LOCALE, SITE_NAME, SITE_URL, safeJsonLd } from '@/lib/seo';

export const metadata: Metadata = {
  title: {
    absolute: PRICING_PAGE_TITLE,
  },
  description: PRICING_PAGE_DESCRIPTION,
  alternates: {
    canonical: `${SITE_URL}/pricing`,
  },
  openGraph: {
    type: 'website',
    locale: SITE_LOCALE,
    siteName: SITE_NAME,
    url: `${SITE_URL}/pricing`,
    title: PRICING_PAGE_TITLE,
    description: PRICING_PAGE_DESCRIPTION,
    images: [
      {
        url: `${SITE_URL}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: PRICING_PAGE_TITLE,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: PRICING_PAGE_TITLE,
    description: PRICING_PAGE_DESCRIPTION,
    images: [`${SITE_URL}/opengraph-image`],
  },
};

const PRICING_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'OfferCatalog',
  name: 'Forfaits d’accès contacts propriétaires TranoGasy',
  url: `${SITE_URL}/pricing`,
  itemListElement: TIME_SUBSCRIPTION_PLANS.map((plan) => ({
    '@type': 'Offer',
    name: `Pass ${plan.name} (${plan.durationLabel})`,
    description: plan.tagline,
    price: plan.amount,
    priceCurrency: 'MGA',
    availability: 'https://schema.org/InStock',
    url: `${SITE_URL}/pricing`,
  })),
};

function PricingLoadingFallback() {
  return (
    <div className="fixed inset-0 z-[130] w-full h-[100dvh] bg-[#F5F5F7] dark:bg-zinc-950 flex flex-col items-center justify-center p-6">
      <div className="w-16 h-16 rounded-full bg-brand-green/20 animate-pulse mb-4" />
      <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400">
        {PRICING_LOADING_TEXT}
      </p>
    </div>
  );
}

export default function PricingPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(PRICING_JSON_LD) }}
      />
      <Suspense fallback={<PricingLoadingFallback />}>
        <PricingExperience />
      </Suspense>
    </>
  );
}
