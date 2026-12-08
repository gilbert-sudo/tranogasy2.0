import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import UserProfileView from '@/components/profile/UserProfileView';
import {
  SITE_LOCALE,
  SITE_NAME,
  SITE_URL,
  fetchServerPublicProfile,
  safeJsonLd,
  truncateSeoText,
} from '@/lib/seo';

export const revalidate = 600; // ISR 10 minutes

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ source?: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const sp = await searchParams;
  const rawId = decodeURIComponent(id || '');
  const sourceParam = sp?.source || null;

  const profile = await fetchServerPublicProfile(rawId, sourceParam);
  const username = profile?.user?.username || rawId || 'Annonceur';
  const totalListings = profile?.stats?.totalListings ?? 0;
  const communes = profile?.stats?.activeCommunes?.slice(0, 3).join(', ');

  const title = `${username} — Annonces immobilières à Madagascar`;
  const description = truncateSeoText(
    profile?.user?.bio ||
      `Découvrez ${totalListings > 0 ? `les ${totalListings} biens immobiliers publiés par ${username}` : `le profil immobilier de ${username}`}${communes ? ` (${communes})` : ''} sur TranoGasy Madagascar.`,
    158,
  );
  const canonicalUrl = `${SITE_URL}/profile/${encodeURIComponent(rawId)}`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    robots: totalListings > 0 ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: {
      type: 'profile',
      locale: SITE_LOCALE,
      siteName: SITE_NAME,
      url: canonicalUrl,
      title,
      description,
      ...(profile?.user?.avatar
        ? { images: [{ url: profile.user.avatar, alt: username }] }
        : {}),
    },
    twitter: {
      card: 'summary',
      title,
      description,
    },
  };
}

export default async function UserProfileDynamicPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ source?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const rawId = decodeURIComponent(id || '');
  const sourceParam = sp?.source || null;
  const profile = await fetchServerPublicProfile(rawId, sourceParam);

  const profileJsonLd = profile?.user
    ? {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        url: `${SITE_URL}/profile/${encodeURIComponent(rawId)}`,
        mainEntity: {
          '@type': 'Person',
          name: profile.user.username || rawId,
          ...(profile.user.avatar ? { image: profile.user.avatar } : {}),
          ...(profile.user.bio ? { description: profile.user.bio } : {}),
        },
      }
    : null;

  return (
    <>
      {profileJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(profileJsonLd) }}
        />
      )}
      <Suspense fallback={<div className="min-h-screen bg-[#F7F8FA] dark:bg-zinc-950" />}>
        <UserProfileView
          identifier={rawId}
          sourceName={sourceParam}
          initialUser={profile?.user ? { ...profile.user, _id: profile.user._id || rawId, username: profile.user.username || rawId } : undefined}
        />
      </Suspense>
    </>
  );
}
