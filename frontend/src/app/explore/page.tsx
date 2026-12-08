import { Metadata } from 'next';
import TranogasyFeed from '@/components/feed/TranogasyFeed';
import { SITE_LOCALE, SITE_NAME, SITE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'TranoFeed — Explorer les Maisons & Appartements à Madagascar',
  description:
    'Parcourez les meilleures annonces immobilières à louer et à vendre à Antananarivo et Madagascar dans un fil immersif plein écran.',
  alternates: {
    canonical: `${SITE_URL}/explore`,
  },
  openGraph: {
    type: 'website',
    locale: SITE_LOCALE,
    siteName: SITE_NAME,
    url: `${SITE_URL}/explore`,
    title: 'TranoFeed — Découverte Immobilière Immersive | TranoGasy',
    description:
      'Découvrez maisons, appartements, villas et locaux commerciaux à Madagascar en un geste.',
    images: [
      {
        url: `${SITE_URL}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: 'TranoFeed — Immobilier Madagascar',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TranoFeed — Découverte Immobilière Immersive | TranoGasy',
    description:
      'Découvrez les biens immobiliers à Madagascar dans un format immersif sur TranoGasy.',
    images: [`${SITE_URL}/opengraph-image`],
  },
};

export default function ExplorePage() {
  return (
    <div className="w-full h-full bg-black">
      <h1 className="sr-only">
        TranoFeed — Explorer les maisons et appartements à Madagascar
      </h1>
      <TranogasyFeed />
    </div>
  );
}
