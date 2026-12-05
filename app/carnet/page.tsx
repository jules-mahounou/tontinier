'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight, Search, UserRoundPen } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useClients, usePayments, usePayouts } from '@/lib/hooks';
import { useToday } from '@/components/access-gate';
import { commissions, overview, paidOn } from '@/lib/stats';
import { formatDayLong, formatDayShort, formatFCFA, plural } from '@/lib/format';
import { startOfMonth } from '@/lib/dates';
import { Avatar, Card, EmptyState, PageHeader, PayButton, ProgressBar, SectionTitle, StateBadge } from '@/components/carnet-ui';

export default function TableauDeBord() {
  const { user, profile } = useAuth();
  const today = useToday();
  const clients = useClients(user?.id);
  const payments = usePayments(user?.id);
  const payouts = usePayouts(user?.id);

  const data = useMemo(() => {
    if (!clients || !payments || !today) return null;
    const o = overview(clients, payments, today);
    const paidTodayIds = new Set(paidOn(clients, payments, today).map((c) => c.id));
    const byId = new Map(clients.map((c) => [c.id, c]));
    const recent = payments
      .filter((p) => !p.deleted_at && p.paid_on === today)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 6)
      .map((p) => ({ p, c: byId.get(p.client_id) }))
      .filter((x) => x.c);
    return { o, paidTodayIds, recent };
  }, [clients, payments, today]);

  const monthCommission = useMemo(
    () => (payouts && today ? commissions(payouts, startOfMonth(today), today) : 0),
    [payouts, today]
  );

  if (!data || !today) return null;
  const { o, paidTodayIds, recent } = data;
  const firstName = profile?.full_name?.trim().split(/\s+/)[0];
  const profileIncomplete = profile !== null && (!profile.full_name || !profile.phone);

  return (
    <main>
      <PageHeader title={firstName ? `Bonjour ${firstName}` : 'Bonjour'} subtitle={capitalize(formatDayLong(today))} />

      {/* Encaissé aujourd'hui : aplat orange */}
      <section className="rounded-3xl bg-primary p-5 text-primary-foreground">
        <p className="text-sm font-medium text-white/80">Encaissé aujourd’hui</p>
        <p className="mt-1 text-4xl font-black tracking-tight">{formatFCFA(o.totals.today)}</p>
        <div className="mt-4 flex items-baseline justify-between text-sm">
          <span>
            <b className="text-lg">{o.paidTodayCount}</b>
            <span className="text-white/80"> / {plural(o.clientCount, 'client')} ont payé</span>
          </span>
          {o.late.length > 0 && <span className="text-white/80">{plural(o.late.length, 'retard')}</span>}
        </div>
        <ProgressBar value={o.paidTodayCount} max={o.clientCount} className="mt-2 bg-white/25 [&>div]:bg-white" />
      </section>

      <div className="mt-3 grid grid-cols-3 gap-3">
        <MiniStat label="Semaine" value={formatFCFA(o.totals.week)} />
        <MiniStat label="Mois" value={formatFCFA(o.totals.month)} />
        <MiniStat label="Commissions" value={formatFCFA(monthCommission)} />
      </div>

      <Link
        href="/carnet/clients?chercher=1"
        className="mt-4 flex h-14 items-center gap-3 rounded-2xl border border-[var(--glass-line)] bg-card px-4 text-muted-foreground transition-colors active:bg-foreground/5"
      >
        <Search className="h-5 w-5" />
        <span className="flex-1 text-base">Chercher un client pour marquer payé</span>
      </Link>

      {profileIncomplete && (
        <Link href="/carnet/profil" className="mt-3 flex items-center gap-3 rounded-2xl bg-primary/10 px-4 py-3 text-sm text-foreground">
          <UserRoundPen className="h-5 w-5 shrink-0 text-primary" />
          <span className="flex-1">Complétez votre profil : votre nom et votre téléphone apparaîtront sur les reçus de vos clients.</span>
          <ArrowRight className="h-4 w-4 text-primary" />
        </Link>
      )}

      {o.clientCount === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="Ajoutez votre premier client"
            text="Reportez les clients de votre carnet papier, avec ce qu’ils ont déjà versé dans le cycle en cours."
            action={
              <Link href="/carnet/clients/nouveau" className="btn-primary">
                Ajouter un client
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <SectionTitle title="Remises à prévoir" count={o.payoutsSoon.length} />
          {o.payoutsSoon.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun cycle ne se termine dans les 3 prochains jours.</p>
          ) : (
            <Card className="divide-y divide-[var(--glass-line)]">
              {o.payoutsSoon.slice(0, 5).map((s) => (
                <Link key={s.client.id} href={`/carnet/client?id=${s.client.id}`} className="flex items-center gap-3 px-4 py-3">
                  <Avatar name={s.client.full_name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-foreground">{s.client.full_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {s.daysToEnd < 0
                        ? 'Cycle terminé'
                        : s.daysToEnd === 0
                          ? 'Fin du cycle aujourd’hui'
                          : `Fin le ${formatDayShort(s.cycleEnd)}`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-foreground">{formatFCFA(s.payoutDue)}</p>
                    <p className="text-[11px] text-muted-foreground">à remettre</p>
                  </div>
                </Link>
              ))}
            </Card>
          )}

          <SectionTitle
            title="En retard"
            count={o.late.length}
            link={o.late.length > 5 ? { href: '/carnet/clients?filtre=retard', label: 'Tout voir' } : undefined}
          />
          {o.late.length === 0 ? (
            <p className="text-sm text-muted-foreground">Personne n’est en retard.</p>
          ) : (
            <Card className="divide-y divide-[var(--glass-line)]">
              {o.late.slice(0, 5).map((s) => (
                <div key={s.client.id} className="flex items-center gap-3 px-4 py-3">
                  <Link href={`/carnet/client?id=${s.client.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar name={s.client.full_name} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{s.client.full_name}</p>
                      <StateBadge state={s.state} lateDays={s.lateDays} />
                    </div>
                  </Link>
                  <PayButton client={s.client} paidToday={paidTodayIds.has(s.client.id)} />
                </div>
              ))}
            </Card>
          )}

          <SectionTitle title="Derniers versements du jour" link={{ href: '/carnet/clients', label: 'Clients' }} />
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun versement aujourd’hui pour l’instant.</p>
          ) : (
            <Card className="divide-y divide-[var(--glass-line)]">
              {recent.map(({ p, c }) => (
                <Link key={p.id} href={`/carnet/client?id=${c!.id}`} className="flex items-center justify-between px-4 py-3">
                  <span className="truncate font-medium text-foreground">{c!.full_name}</span>
                  <span className="font-bold text-primary">+ {formatFCFA(p.amount)}</span>
                </Link>
              ))}
            </Card>
          )}
        </>
      )}
    </main>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function MiniStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="px-3 py-3">
      <p className="text-[11px] font-medium text-muted-foreground">
        {label}
        {hint && <span className="opacity-70"> · {hint}</span>}
      </p>
      <p className="mt-0.5 truncate text-sm font-bold text-foreground">{value}</p>
    </Card>
  );
}
