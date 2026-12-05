import type { Metadata } from 'next';
import { AppFrame } from '@/components/app-frame';

export const metadata: Metadata = {
  title: 'Carnet',
  description: 'Votre carnet de collecte.',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AppFrame>{children}</AppFrame>;
}
