import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/immobilier/', '/properties/', '/search', '/explore', '/pricing', '/create-listing', '/profile/'],
        disallow: [
          '/api/',
          '/account',
          '/dashboard',
          '/favorites',
          '/login',
          '/signup',
          '/property',
        ],
      },
      {
        userAgent: 'Googlebot-Image',
        allow: ['/'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
