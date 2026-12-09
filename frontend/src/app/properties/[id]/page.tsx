import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PropertyDetailsClient from './PropertyDetailsClient';
import PropertyRelatedSeoSection from '@/components/seo/PropertyRelatedSeoSection';
import { normalizeHouseType } from '@/lib/propertyTypes';
import {
  SITE_LOCALE,
  SITE_NAME,
  SITE_URL,
  buildPropertyJsonLd,
  buildPropertySeoDescription,
  buildPropertySeoTitle,
  extractPropertyImageUrls,
  fetchServerProperties,
  fetchServerProperty,
  matchPropertyLocationSlug,
  safeJsonLd,
} from '@/lib/seo';

export const revalidate = 3600; // ISR 1 hour (client hook refreshes viewer-specific state live)

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const { property, notFound: isMissing } = await fetchServerProperty(id);

  if (isMissing) {
    return {
      title: 'Annonce introuvable',
      robots: { index: false, follow: true },
    };
  }

  if (!property) {
    return {
      title: 'Annonce immobilière à Madagascar',
      description:
        'Consultez les détails, photos, prix et localisation de cette propriété vérifiée sur TranoGasy Madagascar.',
      alternates: {
        canonical: `/properties/${encodeURIComponent(id)}`,
      },
    };
  }

  const title = buildPropertySeoTitle(property);
  const description = buildPropertySeoDescription(property);
  const canonicalUrl = `${SITE_URL}/properties/${encodeURIComponent(property._id || id)}`;
  const images = extractPropertyImageUrls(property);

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: 'article',
      locale: SITE_LOCALE,
      siteName: SITE_NAME,
      url: canonicalUrl,
      title,
      description,
      ...(property.created_at ? { publishedTime: property.created_at } : {}),
      ...(property.updated_at ? { modifiedTime: property.updated_at } : {}),
      ...(images.length > 0
        ? {
            images: images.slice(0, 4).map((url) => ({
              url,
              alt: title,
            })),
          }
        : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      ...(images[0] ? { images: [images[0]] } : {}),
    },
  };
}

export default async function PropertyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { property, notFound: isMissing } = await fetchServerProperty(id);

  if (isMissing) {
    notFound();
  }

  let relatedProperties: typeof property[] = [];
  if (property) {
    const locationMatch = matchPropertyLocationSlug(property);
    const canonicalType = normalizeHouseType(property.houseType);
    const relatedQuery =
      locationMatch?.query ||
      property.city?.fokontany ||
      property.city?.commune ||
      undefined;

    const relatedResult = await fetchServerProperties({
      page: 1,
      limit: 6,
      type: property.type === 'sale' ? 'sale' : 'rent',
      houseType: canonicalType || 'all',
      q: relatedQuery,
      revalidateSeconds: 3600,
    });
    relatedProperties = relatedResult.properties;

    if (relatedProperties.filter((p) => p && p._id !== property._id).length < 2) {
      const broader = await fetchServerProperties({
        page: 1,
        limit: 6,
        type: property.type === 'sale' ? 'sale' : 'rent',
        q: locationMatch?.query,
        revalidateSeconds: 3600,
      });
      relatedProperties = broader.properties;
    }
  }

  return (
    <div className="min-h-screen bg-white dark:bg-zinc-900">
      {property && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(buildPropertyJsonLd(property)) }}
        />
      )}
      <PropertyDetailsClient
        propertyId={id}
        initialProperty={property || undefined}
      />
      {property && (
        <PropertyRelatedSeoSection
          property={property}
          relatedProperties={relatedProperties.filter((p): p is NonNullable<typeof p> => Boolean(p))}
        />
      )}
    </div>
  );
}
