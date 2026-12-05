import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Connexion',
  description: 'Connectez-vous à votre carnet Tontinier.',
  alternates: { canonical: '/connexion' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
