import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ReceiptView, ReceiptSkeleton } from './receipt-view';

export const metadata: Metadata = {
  title: 'Votre reçu de tontine',
  description: 'Votre versement et l’état de votre carte, envoyés par votre tontinier.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function ReceiptPage() {
  return (
    <Suspense fallback={<ReceiptSkeleton />}>
      <ReceiptView />
    </Suspense>
  );
}
