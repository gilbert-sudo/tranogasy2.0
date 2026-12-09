import type { Metadata } from 'next';
import LandingNav from '@/components/LandingNav';
import LandingSectionFeed from '@/components/LandingSectionFeed';
import SeoDirectoryFooter, { HOME_SEO_FAQS } from '@/components/seo/SeoDirectoryFooter';
import {
  SITE_URL,
  buildItemListJsonLd,
  fetchServerProperties,
  safeJsonLd,
} from '@/lib/seo';

export const revalidate = 300; // ISR 5 minutes

export const metadata: Metadata = {
  alternates: {
    canonical: SITE_URL,
    languages: {
      'fr-MG': SITE_URL,
      fr: SITE_URL,
      'x-default': SITE_URL,
    },
  },
};

export default async function Home() {
  const { properties: initialProperties, total } = await fetchServerProperties({
    page: 1,
    limit: 10,
    type: 'rent',
  });

  const homeJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      ...(initialProperties.length > 0
        ? [
            buildItemListJsonLd(
              initialProperties,
              'Dernières annonces immobilières à louer à Madagascar',
              SITE_URL,
            ),
          ]
        : []),
      {
        '@type': 'FAQPage',
        mainEntity: HOME_SEO_FAQS.map((faq) => ({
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
        dangerouslySetInnerHTML={{ __html: safeJsonLd(homeJsonLd) }}
      />
      <LandingNav />

      {/* ── Feed container — matches nav width with strictly symmetrical X margins ── */}
      <div className="mx-auto w-full max-w-[2000px] px-4 sm:px-6 md:px-8 lg:px-28 xl:px-32 2xl:px-36 py-4 sm:py-6">
        {/* Landing section feed with SSR initial properties + progressive chunk loading */}
        <LandingSectionFeed initialProperties={initialProperties} />
      </div>

      <SeoDirectoryFooter totalListings={total} />
    </div>
  );
}
