import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Outfit } from "next/font/google";
import "./globals.css";
import BottomNavigation from "@/components/BottomNavigation";
import { ThemeProvider } from "@/components/ThemeProvider";
import AuthModals from "@/components/AuthModals";
import PropertyDetailsModal from "@/components/property/PropertyDetailsModal";
import UserProfileModal from "@/components/profile/UserProfileModal";
import NativeAppBootstrap from "@/components/mobile/NativeAppBootstrap";
import { AGENCY_SUPPORT_PHONE_DISPLAY, APP_PLATFORM } from "@/lib/platform";
import { SITE_LOCALE, SITE_NAME, SITE_URL, safeJsonLd } from "@/lib/seo";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["200", "300", "400", "500", "600", "700"],
});

const DEFAULT_TITLE =
  "TranoGasy — Immobilier Madagascar : Location Maison, Appartement & Villa à Antananarivo";
const DEFAULT_DESCRIPTION =
  "Trouvez votre maison, appartement, villa, bureau ou tsena à louer ou à vendre à Antananarivo et Madagascar. Plus de 14 000 annonces immobilières par mois (trano ahofa), carte interactive et contact direct propriétaire.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: {
    default: DEFAULT_TITLE,
    template: `%s | ${SITE_NAME} Madagascar`,
  },
  description: DEFAULT_DESCRIPTION,
  keywords: [
    "immobilier madagascar",
    "location maison antananarivo",
    "trano ahofa",
    "trano ahofa antananarivo",
    "location appartement antananarivo",
    "location villa ivandry",
    "location maison ambohipo",
    "location maison itaosy",
    "location maison 67ha",
    "vente maison antananarivo",
    "immobilier antananarivo",
    "studio a louer antananarivo",
    "location bureau ankorondrano",
    "location tsena antananarivo",
    "trano amidy madagascar",
    "TranoGasy",
  ],
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: "Real Estate",
  manifest: "/manifest.json",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: SITE_LOCALE,
    url: SITE_URL,
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? {
        verification: {
          google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
        },
      }
    : {}),
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
      { url: "/assets/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
  width: "device-width",
  initialScale: 1,
  ...(APP_PLATFORM !== "web"
    ? { maximumScale: 1, userScalable: false }
    : {}),
  ...(APP_PLATFORM === "ios" ? { viewportFit: "cover" as const } : {}),
};

const ROOT_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": ["Organization", "RealEstateAgent"],
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      alternateName: ["Trano Gasy", "TranoGasy Madagascar", "TranoGasy Immobilier"],
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/assets/icon-512.png`,
        width: 512,
        height: 512,
      },
      image: `${SITE_URL}/opengraph-image`,
      description: DEFAULT_DESCRIPTION,
      telephone: `+261 ${AGENCY_SUPPORT_PHONE_DISPLAY.replace(/^0/, "")}`,
      areaServed: [
        { "@type": "Country", name: "Madagascar" },
        { "@type": "City", name: "Antananarivo" },
        { "@type": "City", name: "Toamasina" },
        { "@type": "City", name: "Antsirabe" },
        { "@type": "City", name: "Mahajanga" },
        { "@type": "City", name: "Nosy Be" },
      ],
      address: {
        "@type": "PostalAddress",
        addressLocality: "Antananarivo",
        addressRegion: "Analamanga",
        addressCountry: "MG",
      },
      contactPoint: {
        "@type": "ContactPoint",
        telephone: `+261 ${AGENCY_SUPPORT_PHONE_DISPLAY.replace(/^0/, "")}`,
        contactType: "customer service",
        areaServed: "MG",
        availableLanguage: ["French", "Malagasy", "English"],
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: `${SITE_NAME} — Immobilier à Madagascar`,
      inLanguage: "fr-MG",
      publisher: {
        "@id": `${SITE_URL}/#organization`,
      },
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${SITE_URL}/search?q={search_term_string}`,
        },
        "query-input": "required name=search_term_string",
      },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" data-platform={APP_PLATFORM} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://maps.googleapis.com" />
        <link rel="preconnect" href="https://maps.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${outfit.variable} antialiased`}
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(ROOT_JSON_LD) }}
        />
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          <div className="flex min-h-screen flex-col bg-background pb-16 md:pb-24 lg:pb-8">
            <NativeAppBootstrap />
            <main className="flex-1">{children}</main>
            <BottomNavigation />
            <AuthModals />
            <PropertyDetailsModal />
            <UserProfileModal />
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
