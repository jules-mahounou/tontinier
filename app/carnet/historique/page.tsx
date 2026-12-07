'use client';

import { useMemo, useState, useDeferredValue } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useClients, usePayments, usePayouts } from '@/lib/hooks';
import { useToday } from '@/components/access-gate';
import { addDays, startOfWeek } from '@/lib/dates';
import { formatDayLong, formatFCFA, plural } from '@/lib/format';
import { Avatar, List, PageHeader, Row } from '@/components/carnet-ui';
import { cn } from '@/lib/utils';
import { HistorySkeleton } from '@/components/skeleton';
import { ListSearch, LoadMore, matches, usePaged } from '@/components/list-tools';

type Tab = 'tout' | 'versements' | 'remises';
const TABS: { id: Tab; label: string }[] = [
  { id: 'tout', label: 'Tout' },
  { id: 'versements', label: 'Versements' },
  { id: 'remises', label: 'Remises' },
];
const WEEKDAYS = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];

interface Op {
  id: string;
  kind: 'versement' | 'remise';
  clientId: string;
  name: string;
  amount: number;
  at: string;
  note: string;
}

export default function HistoriquePage() {
  const { user } = useAuth();
  const today = useToday();
  const clients = useClients(user?.id);
  const payments = usePayments(user?.id);
  const payouts = usePayouts(user?.id);
  const [picked, setPicked] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('tout');
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query);
  const day = picked ?? today;

  // Opérations regroupées par jour (versements annulés exclus)
  const byDay = useMemo(() => {
    const map = new Map<string, Op[]>();
    if (!clients || !payments || !payouts) return map;
    const names = new Map(clients.map((c) => [c.id, c.full_name]));
    const push = (d: string, op: Op) => map.set(d, [...(map.get(d) ?? []), op]);
    for (const p of payments) {
      if (p.deleted_at) continue;
      push(p.paid_on, { id: p.id, kind: 'versement', clientId: p.client_id, name: names.get(p.client_id) ?? 'Client archivé', amount: p.amount, at: p.created_at, note: p.note });
    }
    for (const p of payouts) {
      if (p.deleted_at) continue;
      push(p.paid_on, { id: p.id, kind: 'remise', clientId: p.client_id, name: names.get(p.client_id) ?? 'Client archivé', amount: p.amount, at: p.created_at, note: `Commission ${formatFCFA(p.commission)}` });
    }
    for (const ops of map.values()) ops.sort((a, b) => b.at.localeCompare(a.at));
    return map;
  }, [clients, payments, payouts]);

  const ops = byDay.get(day) ?? [];
  const shown = ops
    .filter((o) => (tab === 'tout' ? true : tab === 'versements' ? o.kind === 'versement' : o.kind === 'remise'))
    .filter((o) => matches(search, o.name, o.note, String(o.amount)));
  // Hook appelé avant tout retour anticipé (règle des hooks)
  const page = usePaged(shown, 25, `${day}|${tab}|${search}`);

  if (!today || !clients) return <HistorySkeleton />;
  const received = ops.filter((o) => o.kind === 'versement').reduce((s, o) => s + o.amount, 0);
  const given = ops.filter((o) => o.kind === 'remise').reduce((s, o) => s + o.amount, 0);
  const week = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(day), i));
  const monthTitle = new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  return (
    <main>
      <PageHeader title="Historique" subtitle="Les opérations d’une journée" />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start xl:gap-8">
      <div className="min-w-0 lg:sticky lg:top-24">
      <div className="stack">
        {/* Semaine : bande sombre, jour choisi dans un rond blanc */}
        <section className="rc bg-neutral-950 px-3 pb-4 pt-3 text-white dark:bg-white/[0.07]">
          <div className="flex items-center justify-between px-1">
            <p className="text-sm font-bold capitalize">{monthTitle}</p>
            <div className="flex items-center gap-1">
              {day !== today && (
                <button type="button" onClick={() => setPicked(null)} className="mr-1 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
                  Aujourd’hui
                </button>
              )}
              <button type="button" aria-label="Semaine précédente" onClick={() => setPicked(addDays(day, -7))} className="flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/10">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Semaine suivante"
                disabled={addDays(startOfWeek(day), 7) > today}
                onClick={() => {
                  const next = addDays(day, 7);
                  setPicked(next > today ? today : next);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/10 disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-7 text-center">
            {week.map((d, i) => {
              const future = d > today;
              const on = d === day;
              const has = (byDay.get(d)?.length ?? 0) > 0;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={future}
                  onClick={() => setPicked(d)}
                  aria-pressed={on}
                  aria-label={formatDayLong(d)}
                  className="flex flex-col items-center gap-1.5 disabled:opacity-30"
                >
                  <span className="text-[11px] text-white/50">{WEEKDAYS[i]}</span>
                  <span
                    className={cn(
                      'flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold transition-colors',
                      on ? 'bg-white text-neutral-950' : d === today ? 'text-primary' : 'text-white/85'
                    )}
                  >
                    {Number(d.slice(8))}
                  </span>
                  <span aria-hidden className={cn('h-1 w-1 rounded-full', has ? 'bg-primary' : 'bg-transparent')} />
                </button>
              );
            })}
          </div>
        </section>

        {/* Totaux du jour */}
        <div className="row">
          <div className="tile px-4 py-3">
            <p className="text-[11px] font-medium text-muted-foreground">Reçu</p>
            <p className="font-bold text-primary">{formatFCFA(received)}</p>
          </div>
          <div className="tile px-4 py-3">
            <p className="text-[11px] font-medium text-muted-foreground">Remis</p>
            <p className="font-bold text-foreground">{formatFCFA(given)}</p>
          </div>
        </div>
      </div>

      </div>
      <div className="min-w-0">
      <p className="mb-3 mt-6 text-sm font-semibold text-foreground first-letter:uppercase lg:mt-0">{formatDayLong(day)}</p>

      {/* Onglets */}
      <div className="row mb-4" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn('rc h-10 text-sm font-semibold transition-colors', tab === t.id ? 'bg-foreground text-background' : 'text-muted-foreground')}
            style={tab === t.id ? undefined : { background: 'var(--field)' }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {ops.length > 0 && (
        <div className="mb-3">
          <ListSearch value={query} onChange={setQuery} placeholder="Client, montant ou note" />
        </div>
      )}

      {shown.length === 0 ? (
        <div className="tile px-6 py-10 text-center">
          <p className="font-semibold text-foreground">{query ? 'Aucun résultat' : 'Aucune opération'}</p>
          <p className="mt-1 text-sm text-muted-foreground">{query ? 'Essayez un autre nom ou montant.' : 'Choisissez un autre jour dans la semaine.'}</p>
        </div>
      ) : (
        <>
          <List>
            {page.visible.map((o) => (
              <Row key={o.id} href={`/carnet/client?id=${o.clientId}`}>
                <Avatar name={o.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-foreground">{o.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {o.kind === 'remise' ? 'Remise' : 'Versement'} ·{' '}
                    {new Date(o.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                    {o.note ? ` · ${o.note}` : ''}
                  </p>
                </div>
                <p className={cn('font-bold', o.kind === 'remise' ? 'text-foreground' : 'text-primary')}>
                  {o.kind === 'remise' ? '−' : '+'} {formatFCFA(o.amount)}
                </p>
              </Row>
            ))}
          </List>
          <LoadMore remaining={page.remaining} onMore={page.more} unit="opération" />
          <p className="mt-3 text-center text-xs text-muted-foreground">{plural(shown.length, 'opération')}</p>
        </>
      )}
      </div>
      </div>
    </main>
  );
}
