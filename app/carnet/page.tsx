'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight, UserRoundPen } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useClients, usePayments, usePayouts } from '@/lib/hooks';
import { useToday } from '@/components/access-gate';
import { overview, paidOn } from '@/lib/stats';
import { clientGaps, collectionRate, holdings, monthToDate, rollingWindow, upcomingRecipients, weekBars } from '@/lib/analytics';
import { formatDayLong, formatFCFA, formatFCFACompact, plural } from '@/lib/format';
import { Avatar, Card, EmptyState, List, PageHeader, PayButton, ProgressBar, Row, SectionTitle, StateBadge } from '@/components/carnet-ui';
import { DotMatrixCard, DumbbellCard, FundsCard, GlowCard, LateBarsCard, MarketCard, RecipientCard, WeekBarsChart } from '@/components/charts';
import { openNewClient } from '@/components/app-actions';
import { DashboardSkeleton } from '@/components/skeleton';

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function TableauDeBord() {
  const { user, profile } = useAuth();
  const today = useToday();
  const clients = useClients(user?.id);
  const payments = usePayments(user?.id);
  const payouts = usePayouts(user?.id);

  const data = useMemo(() => {
    if (!clients || !payments || !payouts || !today) return null;
    const o = overview(clients, payments, today);
    const paidTodayIds = new Set(paidOn(clients, payments, today).map((c) => c.id));
    const byId = new Map(clients.map((c) => [c.id, c]));
    const recent = payments
      .filter((p) => !p.deleted_at && p.paid_on === today)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 6)
      .map((p) => ({ p, c: byId.get(p.client_id) }))
      .filter((x) => x.c);
    const gaps = clientGaps(clients, payments, today);
    return {
      o,
      paidTodayIds,
      recent,
      month: monthToDate(payments, today),
      rate: collectionRate(clients, payments, today),
      funds: holdings(payments, payouts, today),
      week: weekBars(clients, payments, today),
      windows: {
        '7': rollingWindow(payments, today, 7),
        '30': rollingWindow(payments, today, 30),
        '90': rollingWindow(payments, today, 90),
      },
      gaps,
      recipients: upcomingRecipients(clients, payments, today, 7),
    };
  }, [clients, payments, payouts, today]);

  if (!data || !today) return <DashboardSkeleton />;
  const { o, paidTodayIds, recent, month, rate, funds, week, windows, gaps, recipients } = data;
  const firstName = profile?.full_name?.trim().split(/\s+/)[0];
  const profileIncomplete = profile !== null && (!profile.full_name || !profile.phone);

  if (o.clientCount === 0) {
    return (
      <main>
        <PageHeader title={firstName ? `Bonjour ${firstName}` : 'Bonjour'} subtitle={capitalize(formatDayLong(today))} />
        <EmptyState
          title="Ajoutez votre premier client"
          text="Reportez les clients de votre carnet papier, avec les jours déjà payés dans le cycle en cours. Vos statistiques apparaîtront ici."
          action={
            <button type="button" onClick={() => openNewClient()} className="btn-primary">
              Ajouter un client
            </button>
          }
        />
      </main>
    );
  }

  const gapRows = gaps.filter((g) => g.expected > 0 || g.paid > 0);
  const dumbbellRows = gapRows
    .slice(0, 8)
    .map((g) => ({ id: g.status.client.id, label: g.status.client.full_name, expected: g.expected, paid: g.paid, gap: g.gap }));
  const lateRows = o.late
    .slice(0, 6)
    .map((s) => ({ id: s.client.id, label: s.client.full_name, amount: s.lateDays * s.client.daily_amount, days: s.lateDays }));

  return (
    <main>
      <PageHeader title={firstName ? `Bonjour ${firstName}` : 'Bonjour'} subtitle={capitalize(formatDayLong(today))} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:gap-8">
        {/* ── Colonne principale ── */}
        <div className="min-w-0 space-y-3">
          {/* Aujourd'hui + semaine/mois/détenu : un seul bloc */}
          <div className="stack">
            <section className="rc bg-primary p-5 text-primary-foreground">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-white/80">Encaissé aujourd’hui</p>
                  <p className="mt-1 text-4xl font-black tracking-tight">{formatFCFA(o.totals.today)}</p>
                </div>
                {o.late.length > 0 && <span className="rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold">{plural(o.late.length, 'retard')}</span>}
              </div>
              <div className="mt-4 text-sm">
                <b className="text-lg">{o.paidTodayCount}</b>
                <span className="text-white/80"> / {plural(o.clientCount, 'client')} ont payé</span>
              </div>
              <ProgressBar value={o.paidTodayCount} max={o.clientCount} className="mt-2 bg-white/25 [&>div]:bg-white" />
            </section>
            <div className="row">
              <MiniStat label="Semaine" value={formatFCFACompact(o.totals.week)} />
              <MiniStat label="Mois" value={formatFCFACompact(o.totals.month)} />
              <MiniStat label="Détenu" value={formatFCFACompact(funds.held)} />
            </div>
          </div>

          {profileIncomplete && (
            <Link href="/carnet/profil" className="rc flex items-center gap-3 bg-primary/10 px-4 py-3 text-sm text-foreground">
              <UserRoundPen className="h-5 w-5 shrink-0 text-primary" />
              <span className="flex-1">Complétez votre profil : votre nom et votre téléphone apparaîtront sur les reçus de vos clients.</span>
              <ArrowRight className="h-4 w-4 text-primary" />
            </Link>
          )}

          {/* Récipiendaires : ici sur téléphone/tablette, dans la colonne de droite sur ordinateur */}
          <div className="lg:hidden">
            <Recipients recipients={recipients} />
          </div>

          <SectionTitle title="Statistiques" />
          <MarketCard
            title="Encaissé ce mois"
            value={formatFCFA(month.total)}
            delta={month.delta}
            deltaLabel="par rapport au mois dernier à la même date."
            series={month.current.map((p, i, all) => {
              // Moyenne sur 3 jours : une courbe lisible plutôt que des pics quotidiens
              const win = all.slice(Math.max(0, i - 2), i + 1);
              return win.reduce((t, x) => t + x.amount, 0) / win.length;
            })}
            footnote="Pas encore de mois précédent pour comparer."
          />

          <div className="grid grid-cols-2 gap-3">
            <GlowCard
              label="Taux de collecte"
              tag="Ce mois"
              value={rate.rate === null ? '—' : `${rate.rate} %`}
              caption={`${formatFCFACompact(rate.collected)} sur ${formatFCFACompact(rate.expected)} attendus`}
              series={rate.series.map((x) => x.rate)}
            />
            <GlowCard
              label="Fonds détenus"
              tag="30 jours"
              tone="white"
              value={formatFCFACompact(funds.held)}
              caption="Reçu moins remis aux clients"
              series={funds.series.map((p) => p.amount)}
            />
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <WeekBarsChart bars={week} />
            <DotMatrixCard
              windows={{
                '7': { points: windows['7'].current, total: windows['7'].total, delta: windows['7'].delta },
                '30': { points: windows['30'].current, total: windows['30'].total, delta: windows['30'].delta },
                '90': { points: windows['90'].current, total: windows['90'].total, delta: windows['90'].delta },
              }}
            />
          </div>

          {dumbbellRows.length > 0 && <DumbbellCard rows={dumbbellRows} more={gapRows.length - dumbbellRows.length} />}

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <LateBarsCard rows={lateRows} more={Math.max(0, o.late.length - lateRows.length)} />
            <FundsCard collected={funds.collected} paidOut={funds.paidOut} commissions={funds.commissions} held={funds.held} />
          </div>
        </div>

        {/* ── Colonne de droite (ordinateur) / suite (téléphone) : les actions du jour ── */}
        <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <div className="hidden lg:block">
            <Recipients recipients={recipients} vertical />
          </div>

          <SectionTitle
            title="En retard"
            count={o.late.length}
            link={o.late.length > 5 ? { href: '/carnet/clients?filtre=retard', label: 'Tout voir' } : undefined}
          />
          {o.late.length === 0 ? (
            <p className="text-sm text-muted-foreground">Personne n’est en retard.</p>
          ) : (
            <List>
              {o.late.slice(0, 5).map((s) => (
                <Row key={s.client.id}>
                  <Link href={`/carnet/client?id=${s.client.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar name={s.client.full_name} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{s.client.full_name}</p>
                      <StateBadge state={s.state} lateDays={s.lateDays} />
                    </div>
                  </Link>
                  <PayButton client={s.client} paidToday={paidTodayIds.has(s.client.id)} />
                </Row>
              ))}
            </List>
          )}

          <SectionTitle title="Derniers versements du jour" link={{ href: '/carnet/historique', label: 'Historique' }} />
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun versement aujourd’hui pour l’instant.</p>
          ) : (
            <List>
              {recent.map(({ p, c }) => (
                <Row key={p.id} href={`/carnet/client?id=${c!.id}`} className="justify-between">
                  <span className="truncate font-medium text-foreground">{c!.full_name}</span>
                  <span className="font-bold text-primary">+ {formatFCFA(p.amount)}</span>
                </Row>
              ))}
            </List>
          )}
        </aside>
      </div>
    </main>
  );
}

const RECIPIENTS_SHOWN = 4;
const RECIPIENTS_HREF = '/carnet/clients?filtre=bientot';

/** Les 4 plus urgents ; le reste dans Clients › « Fin sous 7 j ». */
function Recipients({ recipients, vertical }: { recipients: ReturnType<typeof upcomingRecipients>; vertical?: boolean }) {
  const shown = recipients.slice(0, RECIPIENTS_SHOWN);
  const more = recipients.length - shown.length;
  return (
    <>
      <SectionTitle
        title="Prochains récipiendaires"
        count={recipients.length}
        link={recipients.length > 0 ? { href: RECIPIENTS_HREF, label: 'Tout voir' } : undefined}
      />
      {recipients.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun cycle ne se termine dans les 7 prochains jours.</p>
      ) : vertical ? (
        <div className="grid gap-3">
          {shown.map((s) => (
            <RecipientCard key={s.client.id} s={s} />
          ))}
          {more > 0 && (
            <Link href={RECIPIENTS_HREF} className="btn-soft text-sm">
              Voir les {plural(more, 'autre')}
            </Link>
          )}
        </div>
      ) : (
        <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 md:grid-cols-3">
          {shown.map((s) => (
            <RecipientCard key={s.client.id} s={s} />
          ))}
          {more > 0 && (
            <Link
              href={RECIPIENTS_HREF}
              className="tile flex min-h-[170px] w-36 shrink-0 snap-start flex-col items-center justify-center gap-2 p-4 text-center sm:w-auto"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                <ArrowRight className="h-5 w-5" />
              </span>
              <span className="text-sm font-semibold text-foreground">Voir les {plural(more, 'autre')}</span>
            </Link>
          )}
        </div>
      )}
    </>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="px-3 py-3">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate text-sm font-bold text-foreground">{value}</p>
    </Card>
  );
}
