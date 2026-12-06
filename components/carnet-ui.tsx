'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Check, ChevronLeft, Loader2, Plus } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { cancelPayment, recordPayment } from '@/lib/store';
import { formatFCFA, initials } from '@/lib/format';
import type { ClientState } from '@/lib/stats';
import type { Client } from '@/lib/types';
import { openReceipt } from '@/components/app-actions';
import { toast } from '@/components/toast';
import { cn } from '@/lib/utils';

/* ── Mise en page ── */

export function PageHeader({ title, subtitle, back, action }: { title: string; subtitle?: ReactNode; back?: string; action?: ReactNode }) {
  return (
    <div className="pb-5 pt-5">
      {back && (
        <Link href={back} className="-ml-1 mb-2 inline-flex items-center gap-0.5 text-sm font-medium text-muted-foreground">
          <ChevronLeft className="h-4 w-4" /> Retour
        </Link>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-black tracking-tight text-foreground">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
    </div>
  );
}

export function SectionTitle({ title, link, count }: { title: string; link?: { href: string; label: string }; count?: number }) {
  return (
    <div className="mb-2 mt-8 flex items-end justify-between">
      <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
        {title}
        {count !== undefined && <span className="ml-1.5 text-primary">{count}</span>}
      </h2>
      {link && (
        <Link href={link.href} className="text-sm font-semibold text-primary">
          {link.label}
        </Link>
      )}
    </div>
  );
}

/** Surface à plat, sans bordure. */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('tile', className)}>{children}</div>;
}

/** Liste de lignes collées : seuls les coins extérieurs sont arrondis. */
export function List({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('stack', className)}>{children}</div>;
}

export function Row({ children, className, href }: { children: ReactNode; className?: string; href?: string }) {
  const cls = cn('tile flex min-h-[60px] items-center gap-3 px-4 py-3', className);
  return href ? (
    <Link href={href} className={cls}>
      {children}
    </Link>
  ) : (
    <div className={cls}>{children}</div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center px-6 py-10 text-center">
      <p className="font-bold text-foreground">{title}</p>
      <p className="mt-1 max-w-xs text-sm text-muted-foreground">{text}</p>
      {action && <div className="mt-5 w-full max-w-xs">{action}</div>}
    </Card>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary',
        className
      )}
    >
      {initials(name)}
    </span>
  );
}

export function ProgressBar({ value, max, className }: { value: number; max: number; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className={cn('h-2 overflow-hidden rounded-full bg-foreground/10', className)} role="progressbar" aria-valuenow={value} aria-valuemax={max}>
      <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}

const STATE_LABEL: Record<ClientState, string> = {
  a_jour: 'À jour',
  en_avance: 'En avance',
  en_retard: 'En retard',
  a_remettre: 'À remettre',
};

export function StateBadge({ state, lateDays }: { state: ClientState; lateDays?: number }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold',
        state === 'en_retard' && 'bg-destructive/10 text-destructive',
        state === 'a_remettre' && 'bg-primary text-primary-foreground',
        (state === 'a_jour' || state === 'en_avance') && 'bg-foreground/[0.06] text-muted-foreground'
      )}
    >
      {state === 'en_retard' && lateDays ? `${lateDays} j de retard` : STATE_LABEL[state]}
    </span>
  );
}

/* ── Le geste principal : « Payé » ── */

/**
 * Enregistre une mise du jour pour le client, avec « Annuler » pendant quelques secondes.
 * `paidToday` : le client a déjà payé aujourd'hui → bouton discret « + 1 mise ».
 */
export function PayButton({ client, paidToday, size = 'sm' }: { client: Client; paidToday: boolean; size?: 'sm' | 'lg' }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);

  const pay = async () => {
    if (!user || busy) return;
    setBusy(true);
    const r = await recordPayment(user.id, client.id);
    setBusy(false);
    if (!r.ok) {
      toast(r.error, { tone: 'error' });
      return;
    }
    const id = r.value.id;
    toast(`${client.full_name} : + ${formatFCFA(r.value.amount)}`, {
      actions: [
        { label: 'Reçu', run: () => openReceipt(client.id, id) },
        { label: 'Annuler', run: () => void cancelPayment(user.id, id) },
      ],
    });
  };

  if (size === 'lg') {
    return (
      <button type="button" onClick={pay} disabled={busy} className="btn-primary h-14 text-lg">
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}
        {paidToday ? 'Ajouter une mise' : `Payé · ${formatFCFA(client.daily_amount)}`}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={pay}
      disabled={busy}
      aria-label={paidToday ? `Ajouter une mise pour ${client.full_name}` : `Marquer ${client.full_name} payé`}
      className={cn(
        'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition-transform active:scale-95 disabled:opacity-60',
        paidToday ? 'bg-primary/10 text-primary' : 'bg-primary text-primary-foreground'
      )}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : paidToday ? <Plus className="h-4 w-4" /> : <Check className="h-4 w-4" />}
      {paidToday ? 'Mise' : 'Payé'}
    </button>
  );
}
