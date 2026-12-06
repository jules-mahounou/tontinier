'use client';

import { Suspense, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Archive, ChevronLeft, ChevronRight, HandCoins, Pencil, Phone, Plus } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useClient, useClientPayments, useClientPayouts } from '@/lib/hooks';
import { useToday } from '@/components/access-gate';
import { clientStatus, cycleCard, type ClientStatus, type CycleCell } from '@/lib/stats';
import { archiveClient, cancelPayment, recordPayment, recordPayout, updateClient } from '@/lib/store';
import { dayKey } from '@/lib/dates';
import { formatDayShort, formatFCFA, plural } from '@/lib/format';
import { isUuid } from '@/lib/validation';
import { Card, EmptyState, List, PageHeader, PayButton, ProgressBar, Row, SectionTitle, StateBadge } from '@/components/carnet-ui';
import { Field, Notice, SubmitButton } from '@/components/auth-ui';
import { ClientForm } from '@/components/client-form';
import { toast } from '@/components/toast';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { Client, Payment, Payout } from '@/lib/types';
import { cn } from '@/lib/utils';
import { DetailSkeleton } from '@/components/skeleton';
import { ListSearch, LoadMore, matches, usePaged } from '@/components/list-tools';

type Sheet = 'modifier' | 'autre' | 'remise' | null;

export default function ClientPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <ClientDetail />
    </Suspense>
  );
}

function ClientDetail() {
  const { user } = useAuth();
  const today = useToday();
  const raw = useSearchParams().get('id');
  const id = raw && isUuid(raw) ? raw : null;
  const client = useClient(user?.id, id);
  const payments = useClientPayments(id);
  const payouts = useClientPayouts(id);
  const [sheet, setSheet] = useState<Sheet>(null);

  const s = useMemo(() => (client && payments && today ? clientStatus(client, payments, today) : null), [client, payments, today]);
  const cells = useMemo(() => (client && payments && today ? cycleCard(client, payments, today) : []), [client, payments, today]);

  if (client === undefined || payments === undefined || !today) return <DetailSkeleton />;
  if (client === null || client.deleted_at) {
    return (
      <main className="pt-6">
        <EmptyState
          title="Client introuvable"
          text="Il a peut-être été archivé, ou le lien est incorrect."
          action={
            <Link href="/carnet/clients" className="btn-primary">
              Voir mes clients
            </Link>
          }
        />
      </main>
    );
  }
  if (!s) return <DetailSkeleton />;

  const paidToday = payments.some((p) => !p.deleted_at && p.paid_on === today);
  const target = client.daily_amount * client.cycle_days;
  const telHref = client.phone ? `tel:${client.phone.replace(/[^\d+]/g, '')}` : null;
  const showPayout = s.payoutDue > 0 && (s.state === 'a_remettre' || s.daysToEnd <= 3);

  return (
    <main>
      <PageHeader title={client.full_name} subtitle={`Mise ${formatFCFA(client.daily_amount)} · cycle de ${client.cycle_days} jours`} back="/carnet/clients" />

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start xl:gap-8">
      <div className="min-w-0 lg:sticky lg:top-24">
      {/* Résumé du cycle + actions : un seul bloc */}
      <div className="stack">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <StateBadge state={s.state} lateDays={s.lateDays} />
            <span className="text-xs text-muted-foreground">
              du {formatDayShort(client.cycle_start)} au {formatDayShort(s.cycleEnd)}
            </span>
          </div>
          <p className="mt-4 text-3xl font-black tracking-tight text-foreground">{formatFCFA(s.paidInCycle)}</p>
          <p className="text-sm text-muted-foreground">sur {formatFCFA(target)} pour ce cycle</p>
          <ProgressBar value={s.paidDays} max={client.cycle_days} className="mt-4" />
          <p className="mt-2 text-xs text-muted-foreground">
            {plural(Math.min(s.paidDays, client.cycle_days), 'mise')} sur {client.cycle_days}
            {s.lateDays > 0 && <span className="font-semibold text-destructive"> · {plural(s.lateDays, 'mise')} en retard</span>}
          </p>
          {telHref && (
            <a href={telHref} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary">
              <Phone className="h-4 w-4" /> {client.phone}
            </a>
          )}
        </Card>
        <PayButton client={client} paidToday={paidToday} size="lg" />
        <div className="row">
          <button type="button" onClick={() => setSheet('autre')} className="btn-soft text-sm">
            <Plus className="h-4 w-4" /> Autre montant
          </button>
          <button type="button" onClick={() => setSheet('modifier')} className="btn-soft text-sm">
            <Pencil className="h-4 w-4" /> Modifier
          </button>
        </div>
      </div>

      {showPayout && (
        <div className="stack mt-6">
          <Card className="flex items-start gap-3 p-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <HandCoins className="h-5 w-5" />
            </span>
            <div>
              <p className="font-bold text-foreground">{s.daysToEnd <= 0 ? 'Cycle terminé' : 'Fin de cycle bientôt'}</p>
              <p className="text-sm text-muted-foreground">
                À remettre : <b className="text-foreground">{formatFCFA(s.payoutDue)}</b> · votre commission {formatFCFA(s.commission)}
              </p>
            </div>
          </Card>
          <button type="button" onClick={() => setSheet('remise')} className="btn-primary">
            Remettre {formatFCFA(s.payoutDue)}
          </button>
        </div>
      )}

      </div>
      <div className="min-w-0 [&>div:first-child]:lg:mt-0">
      <div className="mb-2 mt-8 lg:mt-0"><h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Sa carte</h2></div>
      <CycleGrid key={client.id} cells={cells} />

      <SectionTitle title="Historique" />
      <History payments={payments} payouts={payouts ?? []} />
      </div>
      </div>

      <EditSheet open={sheet === 'modifier'} onClose={() => setSheet(null)} client={client} />
      <OtherPaymentSheet open={sheet === 'autre'} onClose={() => setSheet(null)} client={client} />
      <PayoutSheet open={sheet === 'remise'} onClose={() => setSheet(null)} client={client} status={s} />
    </main>
  );
}

/* ── Feuilles (bottom sheet sur téléphone, fenêtre sur ordinateur) ── */

function EditSheet({ open, onClose, client }: { open: boolean; onClose: () => void; client: Client }) {
  const { user } = useAuth();
  const router = useRouter();
  const [confirmArchive, setConfirmArchive] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Modifier</DialogTitle>
          <DialogDescription>{client.full_name}</DialogDescription>
        </DialogHeader>
        {open && user && (
          <ClientForm
            initial={client}
            submitLabel="Enregistrer"
            onSubmit={async (v) => {
              const r = await updateClient(user.id, client.id, {
                full_name: v.full_name,
                phone: v.phone,
                daily_amount: v.daily_amount,
                cycle_days: v.cycle_days,
                cycle_start: v.cycle_start,
                note: v.note,
              });
              if (!r.ok) return r.error;
              toast('Modifications enregistrées');
              onClose();
              return null;
            }}
            extra={
              confirmArchive ? (
                <div className="stack">
                  <p className="tile px-4 py-3 text-sm text-foreground">
                    Archiver <b>{client.full_name}</b> ? Il disparaît de vos listes, son historique est conservé.
                  </p>
                  <div className="row">
                    <button type="button" onClick={() => setConfirmArchive(false)} className="btn-soft text-sm">
                      Garder
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await archiveClient(user.id, client.id);
                        toast(`${client.full_name} archivé`);
                        onClose();
                        router.replace('/carnet/clients');
                      }}
                      className="btn-danger text-sm"
                    >
                      Archiver
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmArchive(true)} className="mx-auto flex items-center gap-2 py-1 text-sm font-medium text-destructive">
                  <Archive className="h-4 w-4" /> Archiver ce client
                </button>
              )
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function OtherPaymentSheet({ open, onClose, client }: { open: boolean; onClose: () => void; client: Client }) {
  const { user } = useAuth();
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState(dayKey());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || busy) return;
    setBusy(true);
    setError(null);
    const r = await recordPayment(user.id, client.id, { amount, paid_on: day });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    const pid = r.value.id;
    toast(`${client.full_name} : + ${formatFCFA(r.value.amount)}`, {
      action: { label: 'Annuler', run: () => void cancelPayment(user.id, pid) },
    });
    setAmount('');
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Autre montant</DialogTitle>
          <DialogDescription>Plusieurs mises d’un coup, ou un rattrapage à une autre date.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="row">
            <Field label="Montant (F)" inputMode="numeric" placeholder={String(client.daily_amount)} maxLength={12} value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Field label="Date" type="date" max={dayKey()} value={day} onChange={(e) => setDay(e.target.value)} />
          </div>
          {error && <Notice>{error}</Notice>}
          <DialogFooter>
            <SubmitButton busy={busy}>Enregistrer</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PayoutSheet({ open, onClose, client, status }: { open: boolean; onClose: () => void; client: Client; status: ClientStatus }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const payout = async () => {
    if (!user || busy) return;
    setBusy(true);
    const r = await recordPayout(user.id, client.id);
    setBusy(false);
    onClose();
    if (!r.ok) toast(r.error, { tone: 'error' });
    else toast(`Remise enregistrée : ${formatFCFA(r.value.amount)}. Nouveau cycle démarré.`);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Remise de fin de cycle</DialogTitle>
          <DialogDescription>{client.full_name}</DialogDescription>
        </DialogHeader>
        <List>
          <Row className="justify-between">
            <span className="text-sm text-muted-foreground">Versé dans le cycle</span>
            <span className="font-semibold text-foreground">{formatFCFA(status.paidInCycle)}</span>
          </Row>
          <Row className="justify-between">
            <span className="text-sm text-muted-foreground">Votre commission</span>
            <span className="font-semibold text-foreground">− {formatFCFA(status.commission)}</span>
          </Row>
          <Row className="justify-between">
            <span className="text-sm font-semibold text-foreground">À remettre au client</span>
            <span className="text-lg font-black text-primary">{formatFCFA(status.payoutDue)}</span>
          </Row>
        </List>
        <p className="text-xs text-muted-foreground">Une fois confirmée, la remise est enregistrée et un nouveau cycle commence pour ce client.</p>
        <DialogFooter>
          <button type="button" onClick={payout} disabled={busy} className="btn-primary">
            Confirmer la remise
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── La carte du cycle : point orange sur les jours payés ── */

const PAGE = 31;

/** La carte par pages de 31 cases (un cycle d'un an = 12 pages), ouverte sur la page du jour. */
function CycleGrid({ cells }: { cells: CycleCell[] }) {
  const pages = Math.max(1, Math.ceil(cells.length / PAGE));
  const todayIndex = cells.findIndex((c) => c.state === 'today');
  const lastPaid = cells.reduce((last, c, i) => (c.state === 'paid' ? i : last), -1);
  const focus = todayIndex >= 0 ? todayIndex : Math.max(lastPaid, 0);
  const [page, setPage] = useState(Math.floor(focus / PAGE));
  const shown = cells.slice(page * PAGE, page * PAGE + PAGE);
  const paidCount = cells.filter((c) => c.state === 'paid').length;

  return (
    <Card className="p-4">
      {pages > 1 && (
        <div className="mb-3 flex items-center justify-between">
          <button type="button" aria-label="Cases précédentes" disabled={page === 0} onClick={() => setPage(page - 1)} className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground disabled:opacity-30" style={{ background: 'var(--field)' }}>
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="text-center">
            <p className="text-sm font-semibold text-foreground">
              Mises {page * PAGE + 1} à {page * PAGE + shown.length}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {formatDayShort(shown[0].day)} → {formatDayShort(shown[shown.length - 1].day)} · page {page + 1}/{pages}
            </p>
          </div>
          <button type="button" aria-label="Cases suivantes" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground disabled:opacity-30" style={{ background: 'var(--field)' }}>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
      <div className="grid grid-cols-7 gap-y-1.5">
        {shown.map((c) => (
          <div key={c.n} className="flex justify-center">
            <div
              title={`Mise ${c.n} · ${formatDayShort(c.day)}`}
              className={cn(
                'relative flex h-10 w-10 items-center justify-center rounded-full text-sm',
                c.n > 99 && 'text-xs',
                c.state === 'paid' && 'bg-primary/[0.08] font-semibold text-foreground',
                c.state === 'late' && 'font-semibold text-destructive',
                c.state === 'today' && 'font-bold text-primary ring-2 ring-inset ring-primary/60',
                c.state === 'future' && 'text-muted-foreground/60'
              )}
            >
              {c.n}
              {c.state === 'paid' && <span aria-hidden className="absolute bottom-1 h-1 w-1 rounded-full bg-primary" />}
              {c.state === 'late' && <span aria-hidden className="absolute bottom-1 h-1 w-3 rounded-full bg-destructive/50" />}
            </div>
          </div>
        ))}
      </div>
      {pages > 1 && (
        // Vue d'ensemble : une barre par page, remplie selon les cases payées
        <div className="mt-4 flex gap-1" aria-hidden>
          {Array.from({ length: pages }, (_, i) => {
            const slice = cells.slice(i * PAGE, i * PAGE + PAGE);
            const ratio = slice.filter((c) => c.state === 'paid').length / slice.length;
            return (
              <button key={i} type="button" tabIndex={-1} onClick={() => setPage(i)} className={cn('h-1.5 flex-1 overflow-hidden rounded-full', i === page && 'ring-2 ring-primary/40 ring-offset-1 ring-offset-background')} style={{ background: 'var(--field)' }}>
                <span className="block h-full rounded-full bg-primary" style={{ width: `${ratio * 100}%` }} />
              </button>
            );
          })}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <Legend dot="bg-primary" label="Payée" />
        <Legend dot="bg-destructive/60" label="En retard" />
        <Legend dot="ring-2 ring-primary/60" label="Aujourd’hui" />
        <span className="ml-auto font-medium text-foreground">
          {paidCount}/{cells.length}
        </span>
      </div>
    </Card>
  );
}

function Legend({ dot, label }: { dot: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('h-2 w-2 rounded-full', dot)} /> {label}
    </span>
  );
}

/* ── Historique des versements et remises ── */

const HISTORY_STEP = 20;

/** Historique groupé par mois, 20 lignes à la fois (« Voir plus »). */
function History({ payments, payouts }: { payments: Payment[]; payouts: Payout[] }) {
  const { user } = useAuth();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const items = useMemo(
    () =>
      [
        ...payments.map((p) => ({ kind: 'pay' as const, id: p.id, day: p.paid_on, at: p.created_at, amount: p.amount, note: p.note, deleted: !!p.deleted_at })),
        ...payouts
          .filter((p) => !p.deleted_at)
          .map((p) => ({ kind: 'out' as const, id: p.id, day: p.paid_on, at: p.created_at, amount: p.amount, note: `Commission ${formatFCFA(p.commission)}`, deleted: false })),
      ].sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at)),
    [payments, payouts]
  );

  // Total versé par mois (sur tout l'historique, pas seulement les lignes affichées)
  const monthTotals = useMemo(() => {
    const m = new Map<string, number>();
    for (const it of items) if (it.kind === 'pay' && !it.deleted) m.set(it.day.slice(0, 7), (m.get(it.day.slice(0, 7)) ?? 0) + it.amount);
    return m;
  }, [items]);

  const filtered = items.filter((it) =>
    matches(query, formatDayShort(it.day), it.day, it.note, String(it.amount), it.kind === 'out' ? 'remise' : 'versement', it.deleted ? 'annulé' : '')
  );
  const page = usePaged(filtered, HISTORY_STEP, query);

  if (items.length === 0) return <p className="text-sm text-muted-foreground">Aucun versement pour l’instant.</p>;

  const visible = page.visible;
  const groups: { month: string; rows: typeof visible }[] = [];
  for (const it of visible) {
    const month = it.day.slice(0, 7);
    const g = groups[groups.length - 1];
    if (g && g.month === month) g.rows.push(it);
    else groups.push({ month, rows: [it] });
  }
  const monthLabel = (m: string) => {
    const t = new Date(`${m}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    return t.charAt(0).toUpperCase() + t.slice(1);
  };

  return (
    <div className="space-y-4">
      {items.length > 8 && <ListSearch value={query} onChange={setQuery} placeholder="Date, montant, remise, annulé…" />}
      {filtered.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Aucune ligne ne correspond.</p>}
      {groups.map((g) => (
        <div key={g.month}>
          <div className="mb-1.5 flex items-baseline justify-between px-1">
            <p className="text-xs font-semibold text-foreground">{monthLabel(g.month)}</p>
            <p className="text-xs text-muted-foreground">{formatFCFA(monthTotals.get(g.month) ?? 0)} versés</p>
          </div>
          <List>
            {g.rows.map((it) => (
              <Row key={it.id} className={cn(it.deleted && 'opacity-50')}>
                <div className="min-w-0 flex-1">
                  <p className={cn('font-semibold text-foreground', it.deleted && 'line-through')}>
                    {it.kind === 'out' ? 'Remise' : 'Versement'} · {formatDayShort(it.day)}
                  </p>
                  {(it.note || it.deleted) && <p className="truncate text-xs text-muted-foreground">{it.deleted ? 'Annulé' : it.note}</p>}
                </div>
                <p className={cn('font-bold', it.kind === 'out' ? 'text-foreground' : 'text-primary', it.deleted && 'line-through')}>
                  {it.kind === 'out' ? '−' : '+'} {formatFCFA(it.amount)}
                </p>
                {it.kind === 'pay' && !it.deleted && user &&
                  (confirmId === it.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        void cancelPayment(user.id, it.id);
                        setConfirmId(null);
                        toast('Versement annulé');
                      }}
                      className="rounded-lg bg-destructive px-2.5 py-1.5 text-xs font-bold text-destructive-foreground"
                    >
                      Confirmer
                    </button>
                  ) : (
                    <button type="button" onClick={() => setConfirmId(it.id)} className="rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground">
                      Annuler
                    </button>
                  ))}
              </Row>
            ))}
          </List>
        </div>
      ))}
      <LoadMore remaining={page.remaining} onMore={page.more} />
    </div>
  );
}
