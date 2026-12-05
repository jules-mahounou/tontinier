'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useClients, usePayments } from '@/lib/hooks';
import { useToday } from '@/components/access-gate';
import { clientStatus, type ClientStatus } from '@/lib/stats';
import { formatFCFA, normalize, plural } from '@/lib/format';
import { Avatar, Card, EmptyState, PageHeader, PayButton, StateBadge } from '@/components/carnet-ui';
import { cn } from '@/lib/utils';

type Filter = 'tous' | 'a_payer' | 'retard' | 'remise';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'tous', label: 'Tous' },
  { id: 'a_payer', label: 'Pas encore payé' },
  { id: 'retard', label: 'En retard' },
  { id: 'remise', label: 'À remettre' },
];

export default function ClientsPage() {
  return (
    <Suspense fallback={null}>
      <Clients />
    </Suspense>
  );
}

function Clients() {
  const { user } = useAuth();
  const today = useToday();
  const params = useSearchParams();
  const clients = useClients(user?.id);
  const payments = usePayments(user?.id);
  const [query, setQuery] = useState('');
  const initialFilter = params.get('filtre') === 'retard' ? 'retard' : 'tous';
  const [filter, setFilter] = useState<Filter>(initialFilter);

  const rows = useMemo(() => {
    if (!clients || !payments || !today) return null;
    const paidToday = new Set(payments.filter((p) => !p.deleted_at && p.paid_on === today).map((p) => p.client_id));
    return clients
      .filter((c) => !c.deleted_at)
      .map((c) => ({ s: clientStatus(c, payments, today), paidToday: paidToday.has(c.id) }))
      .sort((a, b) => a.s.client.full_name.localeCompare(b.s.client.full_name, 'fr'));
  }, [clients, payments, today]);

  const visible = useMemo(() => {
    if (!rows) return [];
    const q = normalize(query);
    const digits = query.replace(/\D/g, '');
    return rows.filter(({ s, paidToday }) => {
      if (filter === 'a_payer' && paidToday) return false;
      if (filter === 'retard' && s.state !== 'en_retard') return false;
      if (filter === 'remise' && s.state !== 'a_remettre') return false;
      if (!q) return true;
      return normalize(s.client.full_name).includes(q) || (digits.length >= 2 && (s.client.phone ?? '').replace(/\D/g, '').includes(digits));
    });
  }, [rows, query, filter]);

  if (!rows) return null;

  return (
    <main>
      <PageHeader title="Clients" subtitle={plural(rows.length, 'client')} />

      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 bg-background/85 px-4 pb-3 backdrop-blur-xl">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoFocus={params.get('chercher') === '1'}
            placeholder="Nom ou téléphone"
            aria-label="Chercher un client"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            maxLength={80}
            className="glass-input h-14 pl-12 pr-12"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Effacer la recherche"
              className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-muted-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={cn(
                'h-9 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors',
                filter === f.id
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-[var(--glass-line)] text-muted-foreground'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Aucun client pour l’instant"
          text="Ajoutez vos clients un par un, avec ce qu’ils ont déjà versé."
          action={
            <Link href="/carnet/clients/nouveau" className="btn-primary">
              Ajouter un client
            </Link>
          }
        />
      ) : visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Aucun client ne correspond.</p>
      ) : (
        <Card className="divide-y divide-[var(--glass-line)]">
          {visible.map(({ s, paidToday }) => (
            <ClientRow key={s.client.id} s={s} paidToday={paidToday} />
          ))}
        </Card>
      )}
    </main>
  );
}

function ClientRow({ s, paidToday }: { s: ClientStatus; paidToday: boolean }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Link href={`/carnet/client?id=${s.client.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar name={s.client.full_name} />
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{s.client.full_name}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>Mise {formatFCFA(s.client.daily_amount)}</span>
            <span aria-hidden>·</span>
            <span>
              {Math.min(s.paidDays, s.client.cycle_days)}/{s.client.cycle_days}
            </span>
            {s.state !== 'a_jour' && <StateBadge state={s.state} lateDays={s.lateDays} />}
          </div>
        </div>
      </Link>
      <PayButton client={s.client} paidToday={paidToday} />
    </div>
  );
}
