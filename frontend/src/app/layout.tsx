import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Outfit } from "next/font/google";
import "./globals.css";
import BottomNavigation from "@/components/BottomNavigation";
import { ThemeProvider } from "@/components/ThemeProvider";
import AuthModals from "@/components/AuthModals";
import PropertyDetailsModal from "@/components/property/PropertyDetailsModal";
import UserProfileModal from "@/components/profile/UserProfileModal";
import NativeAppBootstrap from "@/components/mobile/NativeAppBootstrap";
import { APP_PLATFORM } from "@/lib/platform";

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

export const metadata: Metadata = {
  metadataBase: new URL("https://www.tranogasy.mg"),
  title: "TranoGasy - Gilbert Madagascar",
  description: "Révolutionnez votre recherche immobilière à Madagascar ! L'application TranoGasy est la première plateforme mobile dédiée à l'immobilier à Madagascar.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
      { url: "/assets/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: [
      { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  ...(APP_PLATFORM === "ios" ? { viewportFit: "cover" as const } : {}),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" data-platform={APP_PLATFORM} suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${outfit.variable} antialiased`}
      >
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
