import type { NextConfig } from "next";

const targetPlatform = process.env.NEXT_PUBLIC_PLATFORM || 'web';
const isStaticMobileExport = process.env.CAP_STATIC_EXPORT === '1';
const baseResolveExtensions = ['.tsx', '.ts', '.jsx', '.js', '.mjs', '.json'];
const platformResolveExtensions =
  targetPlatform === 'ios'
    ? ['.ios.tsx', '.ios.ts', '.ios.jsx', '.ios.js', ...baseResolveExtensions]
    : targetPlatform === 'android'
    ? ['.android.tsx', '.android.ts', '.android.jsx', '.android.js', ...baseResolveExtensions]
    : ['.web.tsx', '.web.ts', '.web.jsx', '.web.js', ...baseResolveExtensions];

const nextConfig: NextConfig = {
  ...(isStaticMobileExport
    ? {
        output: 'export' as const,
        trailingSlash: true,
      }
    : {
        output: 'standalone' as const,
      }),
  allowedDevOrigins: [
    '172.28.224.1',
    '192.168.88.168',
  ],
  turbopack: {
    resolveExtensions: platformResolveExtensions,
  },
  webpack: (config) => {
    config.resolve = config.resolve || {};
    config.resolve.extensions = platformResolveExtensions;
    return config;
  },
  experimental: {
    // Client router cache: reuse already-visited pages instead of re-rendering
    // them on the server on every navigation (Next's default for dynamic pages is 0s).
    staleTimes: {
      dynamic: 60, // seconds — e.g. /explore (force-dynamic)
      static: 300, // seconds — static/ISR pages and prefetched routes
    },
  },
  poweredByHeader: false,
  compress: true,
  ...(!isStaticMobileExport
    ? {
        async headers() {
          return [
            {
              source: '/(.*)',
              headers: [
                { key: 'X-Content-Type-Options', value: 'nosniff' },
                { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
                { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
              ],
            },
          ];
        },
      }
    : {}),
  images: {
    // Serve pre-optimized GCS / static images directly without Vercel Image Optimization
    // (avoids Hobby 5,000/mo transformation limits and broken images at high listing volume).
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'img.tranogasy.mg',
      },
      {
        protocol: 'https',
        hostname: 'storage.googleapis.com',
      },
      {
        protocol: 'https',
        hostname: 'via.placeholder.com',
      },
    ],
  },
};

export default nextConfig;
