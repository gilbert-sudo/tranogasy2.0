import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Profil Annonceur',
  robots: { index: false, follow: true },
};

export default function ProfileBaseLayout({ children }: { children: React.ReactNode }) {
  return children;
}
