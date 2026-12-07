'use client';

import { Suspense, useDeferredValue, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Plus } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useClients, usePayments } from '@/lib/hooks';
import { useToday } from '@/components/access-gate';
import { clientStatus, type ClientStatus } from '@/lib/stats';
import { formatFCFA, plural } from '@/lib/format';
import { openNewClient } from '@/components/app-actions';
import { Avatar, EmptyState, List, PageHeader, PayButton, Row, StateBadge } from '@/components/carnet-ui';
import { cn } from '@/lib/utils';
import { ListSkeleton } from '@/components/skeleton';
import { ListSearch, LoadMore, matches, usePaged } from '@/components/list-tools';

type Filter = 'tous' | 'a_payer' | 'retard' | 'bientot' | 'remise';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'tous', label: 'Tous' },
  { id: 'a_payer', label: 'Pas encore payé' },
  { id: 'retard', label: 'En retard' },
  { id: 'bientot', label: 'Fin sous 7 j' },
  { id: 'remise', label: 'À remettre' },
];

/** Même règle que « Prochains récipiendaires » sur l'accueil. */
const endsSoon = (s: ClientStatus) => s.paidInCycle > 0 && s.daysToEnd <= 7;

export default function ClientsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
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
  const [filter, setFilter] = useState<Filter>(() => {
    const f = params.get('filtre');
    return FILTERS.find((x) => x.id === f)?.id ?? 'tous';
  });
  const [query, setQuery] = useState(() => (params.get('q') ?? '').slice(0, 80));
  // La saisie s'affiche tout de suite, la liste suit dès que possible
  const search = useDeferredValue(query);

  const rows = useMemo(() => {
    if (!clients || !payments || !today) return null;
    const paidToday = new Set(payments.filter((p) => !p.deleted_at && p.paid_on === today).map((p) => p.client_id));
    return clients
      .filter((c) => !c.deleted_at)
      .map((c) => ({ s: clientStatus(c, payments, today), paidToday: paidToday.has(c.id) }))
      .sort((a, b) => a.s.client.full_name.localeCompare(b.s.client.full_name, 'fr'));
  }, [clients, payments, today]);

  const counts = useMemo(() => {
    const r = rows ?? [];
    return {
      tous: r.length,
      a_payer: r.filter((x) => !x.paidToday).length,
      retard: r.filter((x) => x.s.state === 'en_retard').length,
      bientot: r.filter((x) => endsSoon(x.s)).length,
      remise: r.filter((x) => x.s.state === 'a_remettre').length,
    } satisfies Record<Filter, number>;
  }, [rows]);

  const visible = useMemo(
    () =>
      (rows ?? []).filter(({ s, paidToday }) => {
        if (!matches(search, s.client.full_name, s.client.phone, s.client.note)) return false;
        if (filter === 'a_payer') return !paidToday;
        if (filter === 'retard') return s.state === 'en_retard';
        if (filter === 'remise') return s.state === 'a_remettre';
        if (filter === 'bientot') return endsSoon(s);
        return true;
      })
      // Récipiendaires : du plus urgent au moins urgent, comme sur l'accueil
      .sort((a, b) => (filter === 'bientot' ? a.s.daysToEnd - b.s.daysToEnd : 0)),
    [rows, filter, search]
  );
  const page = usePaged(visible, 25, `${filter}|${search}`);

  if (!rows) return <ListSkeleton />;

  return (
    <main className="mx-auto max-w-3xl">
      <PageHeader
        title="Clients"
        subtitle={plural(rows.length, 'client')}
        action={
          <button
            type="button"
            onClick={() => openNewClient()}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground active:scale-95"
          >
            <Plus className="h-4 w-4" /> Nouveau
          </button>
        }
      />

      {rows.length > 0 && (
        <div className="mb-3">
          <ListSearch value={query} onChange={setQuery} placeholder="Nom, téléphone ou note" />
        </div>
      )}

      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
            className={cn(
              'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors',
              filter === f.id ? 'bg-foreground text-background' : 'text-muted-foreground'
            )}
            style={filter === f.id ? undefined : { background: 'var(--field)' }}
          >
            {f.label}
            <span className={cn('text-xs', filter === f.id ? 'text-primary' : 'opacity-60')}>{counts[f.id]}</span>
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Aucun client pour l’instant"
          text="Ajoutez vos clients un par un, avec les jours déjà payés dans leur carnet."
          action={
            <button type="button" onClick={() => openNewClient()} className="btn-primary">
              Ajouter un client
            </button>
          }
        />
      ) : visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{query ? 'Aucun client ne correspond.' : 'Personne dans cette liste.'}</p>
      ) : (
        <>
          <List>
            {page.visible.map(({ s, paidToday }) => (
              <ClientRow key={s.client.id} s={s} paidToday={paidToday} />
            ))}
          </List>
          <LoadMore remaining={page.remaining} onMore={page.more} unit="client" />
        </>
      )}
    </main>
  );
}

function ClientRow({ s, paidToday }: { s: ClientStatus; paidToday: boolean }) {
  return (
    <Row>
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
    </Row>
  );
}
