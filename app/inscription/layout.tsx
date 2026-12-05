import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Créer un compte',
  description: 'Créez votre carnet de tontine gratuit : vos clients, leurs cotisations et vos statistiques, même sans internet.',
  alternates: { canonical: '/inscription' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
