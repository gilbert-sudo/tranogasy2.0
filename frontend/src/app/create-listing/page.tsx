import { Metadata } from 'next';
import CreateListingForm from '@/components/listing/CreateListingForm';
import { SITE_LOCALE, SITE_NAME, SITE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Publier une annonce immobilière gratuite à Madagascar',
  description:
    'Publiez gratuitement votre maison, appartement, villa, bureau ou tsena à louer ou à vendre à Antananarivo et partout à Madagascar sur TranoGasy.',
  alternates: {
    canonical: `${SITE_URL}/create-listing`,
  },
  openGraph: {
    type: 'website',
    locale: SITE_LOCALE,
    siteName: SITE_NAME,
    url: `${SITE_URL}/create-listing`,
    title: 'Publier une annonce immobilière à Madagascar | TranoGasy',
    description:
      'Trouvez rapidement des locataires ou acheteurs sérieux à Madagascar en publiant votre bien sur TranoGasy.',
    images: [
      {
        url: `${SITE_URL}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: 'Publier une annonce immobilière sur TranoGasy',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Publier une annonce immobilière à Madagascar | TranoGasy',
    description:
      'Publiez gratuitement votre bien immobilier à Antananarivo et partout à Madagascar sur TranoGasy.',
    images: [`${SITE_URL}/opengraph-image`],
  },
};

export default function CreateListingPage() {
  return <CreateListingForm />;
}
