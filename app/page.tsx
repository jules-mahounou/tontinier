'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';

/** Aiguillage : carnet si connecté, sinon connexion. */
export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading) router.replace(user ? '/carnet' : '/connexion');
  }, [loading, user, router]);

  return <main className="min-h-screen bg-tontine-orange" aria-busy="true" />;
}
