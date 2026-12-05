import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Tontinier',
  description: 'Ouverture de l\'app.',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
