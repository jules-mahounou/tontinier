'use client';

import { useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '@/lib/auth-context';
import { useSync } from '@/components/sync-provider';
import { db } from '@/lib/local-db';
import { dayKey } from '@/lib/dates';
import { overview } from '@/lib/stats';
import { formatFCFA } from '@/lib/format';
import { AccessGate } from '@/components/access-gate';
import { ThemeToggle } from '@/components/theme';

// Écran provisoire : vérifie que toute la chaîne fonctionne. Le design viendra ensuite.
export default function CarnetPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading && !user) router.replace('/connexion');
  }, [loading, user, router]);
  return (
    <AccessGate>
      <Carnet />
    </AccessGate>
  );
}

function Carnet() {
  const { user, loading, signOut } = useAuth();
  const { online, pending, syncing, error } = useSync();

  const clients = useLiveQuery(
    () => (user ? db.clients.where('[collector_id+full_name]').between([user.id, ''], [user.id, '￿']).toArray() : []),
    [user?.id]
  );
  const payments = useLiveQuery(
    () => (user ? db.payments.where('[collector_id+synced]').between([user.id, 0], [user.id, 1], true, true).toArray() : []),
    [user?.id]
  );
  const o = useMemo(() => overview(clients ?? [], payments ?? [], dayKey()), [clients, payments]);

  if (loading || !user) return null;

  return (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-primary">Carnet</h1>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">
            {online ? (syncing ? 'Synchro…' : pending ? `${pending} en attente` : 'À jour') : 'Hors ligne'}
          </span>
          <ThemeToggle />
        </div>
      </header>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border p-3"><dt className="text-xs text-muted-foreground">Aujourd'hui</dt><dd className="font-semibold">{formatFCFA(o.totals.today)}</dd></div>
        <div className="rounded-lg border p-3"><dt className="text-xs text-muted-foreground">Semaine</dt><dd className="font-semibold">{formatFCFA(o.totals.week)}</dd></div>
        <div className="rounded-lg border p-3"><dt className="text-xs text-muted-foreground">Mois</dt><dd className="font-semibold">{formatFCFA(o.totals.month)}</dd></div>
      </dl>
      <p className="text-sm">
        {o.paidTodayCount} / {o.clientCount} clients ont payé aujourd'hui · {o.late.length} en retard ·{' '}
        {o.payoutsSoon.length} remise(s) proche(s)
      </p>
      <button onClick={() => void signOut()} className="text-sm text-muted-foreground underline">
        Se déconnecter
      </button>
    </main>
  );
}
