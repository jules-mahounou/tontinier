import { addDays, diffDays, startOfMonth, startOfWeek } from './dates';
import { clientStatus, type ClientStatus } from './stats';
import type { Client, Payment, Payout } from './types';

/**
 * Statistiques pour les graphiques du tableau de bord. Fonctions pures,
 * calculées sur la base locale (disponibles hors ligne).
 */

const alive = <T extends { deleted_at: string | null }>(rows: T[]) => rows.filter((r) => !r.deleted_at);

export interface DayPoint {
  day: string;
  amount: number;
}

/** Encaissé jour par jour, de `from` à `to` inclus (jours sans versement à 0). */
export function dailySeries(payments: Payment[], from: string, to: string): DayPoint[] {
  const n = diffDays(from, to) + 1;
  if (n <= 0) return [];
  const byDay = new Map<string, number>();
  for (const p of alive(payments)) {
    if (p.paid_on >= from && p.paid_on <= to) byDay.set(p.paid_on, (byDay.get(p.paid_on) ?? 0) + p.amount);
  }
  return Array.from({ length: n }, (_, i) => {
    const day = addDays(from, i);
    return { day, amount: byDay.get(day) ?? 0 };
  });
}

const sumOf = (pts: DayPoint[]) => pts.reduce((s, p) => s + p.amount, 0);

/** Variation en % (null si la période précédente est vide : pas de comparaison honnête possible). */
export function change(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export interface Window {
  current: DayPoint[];
  total: number;
  previousTotal: number;
  delta: number | null;
}

/** Les `days` derniers jours jusqu'à `today`, comparés aux `days` jours d'avant. */
export function rollingWindow(payments: Payment[], today: string, days: number): Window {
  const from = addDays(today, -(days - 1));
  const current = dailySeries(payments, from, today);
  const previous = dailySeries(payments, addDays(from, -days), addDays(from, -1));
  const total = sumOf(current);
  const previousTotal = sumOf(previous);
  return { current, total, previousTotal, delta: change(total, previousTotal) };
}

/** Mois en cours jusqu'à aujourd'hui, comparé au même nombre de jours du mois précédent. */
export function monthToDate(payments: Payment[], today: string): Window {
  const from = startOfMonth(today);
  const span = diffDays(from, today);
  const prevFrom = startOfMonth(addDays(from, -1));
  const prevTo = addDays(prevFrom, span);
  const current = dailySeries(payments, from, today);
  const prevEnd = prevTo < from ? prevTo : addDays(from, -1);
  const previousTotal = sumOf(dailySeries(payments, prevFrom, prevEnd));
  const total = sumOf(current);
  return { current, total, previousTotal, delta: change(total, previousTotal) };
}

/** Ce que le cycle d'un client attend un jour donné (0 hors de son cycle en cours). */
function expectedOn(c: Client, day: string): number {
  if (c.deleted_at) return 0;
  const end = addDays(c.cycle_start, c.cycle_days - 1);
  return day >= c.cycle_start && day <= end ? c.daily_amount : 0;
}

/** Montant attendu entre deux jours (somme des mises des cycles en cours). */
export function expectedBetween(clients: Client[], from: string, to: string): number {
  let total = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) for (const c of clients) total += expectedOn(c, d);
  return total;
}

export interface CollectionRate {
  collected: number;
  expected: number;
  /** Encaissé / attendu, en % (peut dépasser 100 avec les avances et rattrapages) */
  rate: number | null;
  /** Taux cumulé jour après jour, pour la courbe */
  series: { day: string; rate: number }[];
}

/** Taux de collecte du mois en cours. */
export function collectionRate(clients: Client[], payments: Payment[], today: string): CollectionRate {
  const from = startOfMonth(today);
  const days = dailySeries(payments, from, today);
  let cumCollected = 0;
  let cumExpected = 0;
  const series = days.map((p) => {
    cumCollected += p.amount;
    for (const c of clients) cumExpected += expectedOn(c, p.day);
    return { day: p.day, rate: cumExpected > 0 ? Math.round((cumCollected / cumExpected) * 100) : 0 };
  });
  return {
    collected: cumCollected,
    expected: cumExpected,
    rate: cumExpected > 0 ? Math.round((cumCollected / cumExpected) * 100) : null,
    series,
  };
}

export interface Holdings {
  /** Tous les versements reçus */
  collected: number;
  /** Montants rendus aux clients lors des remises */
  paidOut: number;
  /** Commissions gardées lors des remises */
  commissions: number;
  /** Ce que le collecteur détient pour ses clients = reçu − remis */
  held: number;
  /** Fonds détenus jour après jour (30 derniers jours), pour la courbe */
  series: DayPoint[];
}

export function holdings(payments: Payment[], payouts: Payout[], today: string, days = 30): Holdings {
  const pays = alive(payments);
  const outs = alive(payouts);
  const collected = pays.reduce((s, p) => s + p.amount, 0);
  const paidOut = outs.reduce((s, p) => s + p.amount, 0);
  const commissions = outs.reduce((s, p) => s + p.commission, 0);
  const from = addDays(today, -(days - 1));
  // Solde avant la période, puis cumul jour par jour : un seul passage
  let balance = 0;
  const delta = new Map<string, number>();
  for (const p of pays) {
    if (p.paid_on < from) balance += p.amount;
    else delta.set(p.paid_on, (delta.get(p.paid_on) ?? 0) + p.amount);
  }
  for (const o of outs) {
    if (o.paid_on < from) balance -= o.amount;
    else delta.set(o.paid_on, (delta.get(o.paid_on) ?? 0) - o.amount);
  }
  const series = Array.from({ length: days }, (_, i) => {
    const day = addDays(from, i);
    balance += delta.get(day) ?? 0;
    return { day, amount: balance };
  });
  return { collected, paidOut, commissions, held: collected - paidOut, series };
}

export interface WeekBar {
  day: string;
  /** Encaissé (jours passés et aujourd'hui) */
  collected: number;
  /** Attendu selon les cycles (sert de prévision pour les jours à venir) */
  expected: number;
  future: boolean;
  today: boolean;
}

/** La semaine en cours, du lundi au dimanche. */
export function weekBars(clients: Client[], payments: Payment[], today: string): WeekBar[] {
  const monday = startOfWeek(today);
  const series = dailySeries(payments, monday, addDays(monday, 6));
  return series.map((p) => ({
    day: p.day,
    collected: p.day <= today ? p.amount : 0,
    expected: clients.reduce((s, c) => s + expectedOn(c, p.day), 0),
    future: p.day > today,
    today: p.day === today,
  }));
}

export interface ClientGap {
  status: ClientStatus;
  /** Attendu à ce jour dans le cycle */
  expected: number;
  /** Versé dans le cycle */
  paid: number;
  /** paid − expected (négatif = retard, positif = avance) */
  gap: number;
}

/** Attendu vs versé pour chaque client actif, du plus grand retard à la plus grande avance. */
export function clientGaps(clients: Client[], payments: Payment[], today: string): ClientGap[] {
  return alive(clients)
    .map((c) => {
      const status = clientStatus(c, payments, today);
      const expected = status.expectedDays * c.daily_amount;
      const paid = status.paidInCycle;
      return { status, expected, paid, gap: paid - expected };
    })
    .sort((a, b) => a.gap - b.gap);
}

/** Prochains récipiendaires : cycles qui se terminent dans `withinDays` jours (ou déjà terminés). */
export function upcomingRecipients(clients: Client[], payments: Payment[], today: string, withinDays = 7): ClientStatus[] {
  return alive(clients)
    .map((c) => clientStatus(c, payments, today))
    .filter((s) => s.paidInCycle > 0 && s.daysToEnd <= withinDays)
    .sort((a, b) => a.daysToEnd - b.daysToEnd);
}
