import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Détail de la propriété',
  robots: { index: false, follow: true },
};

export default function StaticPropertyFallbackLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
