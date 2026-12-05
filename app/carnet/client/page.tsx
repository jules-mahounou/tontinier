'use client';

import { Suspense, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { HandCoins, Pencil, Phone } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useClient, useClientPayments, useClientPayouts } from '@/lib/hooks';
import { useToday } from '@/components/access-gate';
import { clientStatus, cycleCard, type CycleCell } from '@/lib/stats';
import { cancelPayment, recordPayment, recordPayout } from '@/lib/store';
import { dayKey } from '@/lib/dates';
import { formatDayShort, formatFCFA, plural } from '@/lib/format';
import { isUuid } from '@/lib/validation';
import { Card, EmptyState, PageHeader, PayButton, ProgressBar, SectionTitle, StateBadge } from '@/components/carnet-ui';
import { Field, Notice, SubmitButton } from '@/components/auth-ui';
import { toast } from '@/components/toast';
import type { Client, Payment, Payout } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function ClientPage() {
  return (
    <Suspense fallback={null}>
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

  const s = useMemo(() => (client && payments && today ? clientStatus(client, payments, today) : null), [client, payments, today]);
  const cells = useMemo(() => (client && payments && today ? cycleCard(client, payments, today) : []), [client, payments, today]);

  if (client === undefined || payments === undefined || !today) return null;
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
  if (!s) return null;

  const paidToday = payments.some((p) => !p.deleted_at && p.paid_on === today);
  const target = client.daily_amount * client.cycle_days;
  const telHref = client.phone ? `tel:${client.phone.replace(/[^\d+]/g, '')}` : null;

  return (
    <main>
      <PageHeader
        title={client.full_name}
        subtitle={`Mise ${formatFCFA(client.daily_amount)} · cycle de ${client.cycle_days} jours`}
        back="/carnet/clients"
        action={
          <Link
            href={`/carnet/client/modifier?id=${client.id}`}
            aria-label="Modifier le client"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--glass-line)] text-muted-foreground"
          >
            <Pencil className="h-4 w-4" />
          </Link>
        }
      />

      <Card className="p-5">
        <div className="flex items-center justify-between">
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

      <div className="mt-4">
        <PayButton client={client} paidToday={paidToday} size="lg" />
      </div>
      <OtherPayment client={client} />

      {s.payoutDue > 0 && (s.state === 'a_remettre' || s.daysToEnd <= 3) && (
        <PayoutCard client={client} amount={s.payoutDue} commission={s.commission} ended={s.daysToEnd <= 0} />
      )}

      <SectionTitle title="Sa carte" />
      <CycleGrid cells={cells} />

      <SectionTitle title="Historique" />
      <History payments={payments} payouts={payouts ?? []} />
    </main>
  );
}

/* ── Autre montant ou autre date (rattrapage, report) ── */

function OtherPayment({ client }: { client: Client }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState(dayKey());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-3 w-full text-center text-sm font-semibold text-primary">
        Autre montant ou autre date
      </button>
    );
  }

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
    setOpen(false);
  };

  return (
    <Card className="mt-3 p-4">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Montant (F)" inputMode="numeric" placeholder={String(client.daily_amount)} maxLength={12} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <Field label="Date" type="date" max={dayKey()} value={day} onChange={(e) => setDay(e.target.value)} />
        </div>
        {error && <Notice>{error}</Notice>}
        <div className="flex gap-3">
          <button type="button" onClick={() => setOpen(false)} className="h-12 flex-1 rounded-xl border border-[var(--glass-line)] text-sm font-semibold text-muted-foreground">
            Fermer
          </button>
          <div className="flex-1">
            <SubmitButton busy={busy}>Enregistrer</SubmitButton>
          </div>
        </div>
      </form>
    </Card>
  );
}

/* ── Remise de fin de cycle ── */

function PayoutCard({ client, amount, commission, ended }: { client: Client; amount: number; commission: number; ended: boolean }) {
  const { user } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const payout = async () => {
    if (!user || busy) return;
    setBusy(true);
    const r = await recordPayout(user.id, client.id);
    setBusy(false);
    setConfirming(false);
    if (!r.ok) toast(r.error, { tone: 'error' });
    else toast(`Remise enregistrée : ${formatFCFA(r.value.amount)}. Nouveau cycle démarré.`);
  };

  return (
    <Card className="mt-6 border-primary/40 p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <HandCoins className="h-5 w-5" />
        </span>
        <div>
          <p className="font-bold text-foreground">{ended ? 'Cycle terminé' : 'Fin de cycle bientôt'}</p>
          <p className="text-sm text-muted-foreground">
            À remettre : <b className="text-foreground">{formatFCFA(amount)}</b> · votre commission {formatFCFA(commission)}
          </p>
        </div>
      </div>
      {confirming ? (
        <div className="mt-4 flex gap-3">
          <button type="button" onClick={() => setConfirming(false)} className="h-12 flex-1 rounded-xl border border-[var(--glass-line)] text-sm font-semibold text-muted-foreground">
            Pas encore
          </button>
          <button type="button" onClick={payout} disabled={busy} className="btn-primary flex-1">
            Confirmer
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="btn-primary mt-4">
          Remettre {formatFCFA(amount)}
        </button>
      )}
    </Card>
  );
}

/* ── La carte du cycle, case par case ── */

function CycleGrid({ cells }: { cells: CycleCell[] }) {
  return (
    <Card className="p-4">
      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((c) => (
          <div
            key={c.n}
            title={`Mise ${c.n} · ${formatDayShort(c.day)}`}
            className={cn(
              'flex aspect-square items-center justify-center rounded-lg text-xs font-semibold',
              c.state === 'paid' && 'bg-primary text-primary-foreground',
              c.state === 'late' && 'border border-destructive/50 text-destructive',
              c.state === 'today' && 'border-2 border-primary text-primary',
              c.state === 'future' && 'bg-foreground/[0.05] text-muted-foreground'
            )}
          >
            {c.n}
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <Legend className="bg-primary" label="Payée" />
        <Legend className="border border-destructive/60" label="En retard" />
        <Legend className="border-2 border-primary" label="Aujourd’hui" />
        <Legend className="bg-foreground/10" label="À venir" />
      </div>
    </Card>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('h-3 w-3 rounded', className)} /> {label}
    </span>
  );
}

/* ── Historique des versements et remises ── */

function History({ payments, payouts }: { payments: Payment[]; payouts: Payout[] }) {
  const { user } = useAuth();
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const items = [
    ...payments.map((p) => ({ kind: 'pay' as const, id: p.id, day: p.paid_on, at: p.created_at, amount: p.amount, note: p.note, deleted: !!p.deleted_at })),
    ...payouts.filter((p) => !p.deleted_at).map((p) => ({ kind: 'out' as const, id: p.id, day: p.paid_on, at: p.created_at, amount: p.amount, note: `Commission ${formatFCFA(p.commission)}`, deleted: false })),
  ].sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at));

  if (items.length === 0) return <p className="text-sm text-muted-foreground">Aucun versement pour l’instant.</p>;

  return (
    <Card className="divide-y divide-[var(--glass-line)]">
      {items.slice(0, 60).map((it) => (
        <div key={it.id} className={cn('flex items-center gap-3 px-4 py-3', it.deleted && 'opacity-50')}>
          <div className="min-w-0 flex-1">
            <p className={cn('font-semibold text-foreground', it.deleted && 'line-through')}>
              {it.kind === 'out' ? 'Remise' : 'Versement'} · {formatDayShort(it.day)}
            </p>
            {(it.note || it.deleted) && <p className="truncate text-xs text-muted-foreground">{it.deleted ? 'Annulé' : it.note}</p>}
          </div>
          <p className={cn('font-bold', it.kind === 'out' ? 'text-foreground' : 'text-primary', it.deleted && 'line-through')}>
            {it.kind === 'out' ? '−' : '+'} {formatFCFA(it.amount)}
          </p>
          {it.kind === 'pay' && !it.deleted && user && (
            confirmId === it.id ? (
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
            )
          )}
        </div>
      ))}
    </Card>
  );
}
