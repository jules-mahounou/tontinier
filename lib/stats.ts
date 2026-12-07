import { addDays, diffDays, startOfMonth, startOfWeek } from './dates';
import type { Client, Payment, Payout } from './types';

/**
 * Statistiques du carnet — fonctions pures, calculées sur la base locale
 * (donc disponibles hors ligne).
 *
 * MODÈLE PROVISOIRE, à confirmer avec le tontinier :
 * - chaque client a une mise fixe par jour (`daily_amount`) ;
 * - un cycle dure `cycle_days` jours (31 par défaut) à partir de `cycle_start` ;
 * - un client peut payer plusieurs jours d'un coup (le montant est converti en jours) ;
 * - à la remise, le collecteur garde une mise comme commission.
 */

const alive = <T extends { deleted_at: string | null }>(rows: T[]) => rows.filter((r) => !r.deleted_at);

/**
 * Versements vivants regroupés par client, calculés une seule fois par liste
 * (la liste vient de la base locale et ne change de référence qu'à une vraie
 * modification). Évite de reparcourir tous les versements pour chaque client.
 */
const byClientCache = new WeakMap<Payment[], Map<string, Payment[]>>();
export function paymentsByClient(payments: Payment[]): Map<string, Payment[]> {
  let m = byClientCache.get(payments);
  if (!m) {
    m = new Map();
    for (const p of payments) {
      if (p.deleted_at) continue;
      const list = m.get(p.client_id);
      if (list) list.push(p);
      else m.set(p.client_id, [p]);
    }
    byClientCache.set(payments, m);
  }
  return m;
}
const sum = (rows: { amount: number }[]) => rows.reduce((s, r) => s + r.amount, 0);

export interface Totals {
  today: number;
  week: number;
  month: number;
}

/** Encaissé aujourd'hui, cette semaine (depuis lundi), ce mois. */
export function totals(payments: Payment[], today: string): Totals {
  const p = alive(payments);
  const week = startOfWeek(today);
  const month = startOfMonth(today);
  const between = (from: string) => p.filter((x) => x.paid_on >= from && x.paid_on <= today);
  return {
    today: sum(p.filter((x) => x.paid_on === today)),
    week: sum(between(week)),
    month: sum(between(month)),
  };
}

/** Clients qui ont payé un jour donné. */
export function paidOn(clients: Client[], payments: Payment[], day: string): Client[] {
  const ids = new Set(alive(payments).filter((p) => p.paid_on === day).map((p) => p.client_id));
  return alive(clients).filter((c) => ids.has(c.id));
}

export type ClientState = 'a_jour' | 'en_retard' | 'a_remettre' | 'en_avance';

export interface ClientStatus {
  client: Client;
  /** Dernier jour du cycle en cours */
  cycleEnd: string;
  /** Total versé depuis le début du cycle */
  paidInCycle: number;
  /** Nombre de mises couvertes par ce total */
  paidDays: number;
  /** Mises attendues à aujourd'hui */
  expectedDays: number;
  /** Mises de retard (0 si à jour) */
  lateDays: number;
  /** Jours avant la fin du cycle (négatif : cycle terminé) */
  daysToEnd: number;
  /** Commission du collecteur pour ce cycle (une mise, plafonnée au total versé) */
  commission: number;
  /** Ce que le client récupère à la remise */
  payoutDue: number;
  state: ClientState;
}

export function clientStatus(client: Client, payments: Payment[], today: string): ClientStatus {
  const cycleEnd = addDays(client.cycle_start, client.cycle_days - 1);
  const mine = (paymentsByClient(payments).get(client.id) ?? []).filter((p) => p.paid_on >= client.cycle_start);
  const paidInCycle = sum(mine);
  const paidDays = Math.floor(paidInCycle / client.daily_amount);
  const elapsed = diffDays(client.cycle_start, today) + 1;
  const expectedDays = Math.min(Math.max(elapsed, 0), client.cycle_days);
  const lateDays = Math.max(0, expectedDays - paidDays);
  const daysToEnd = diffDays(today, cycleEnd);
  const commission = Math.min(client.daily_amount, paidInCycle);
  const payoutDue = paidInCycle - commission;

  let state: ClientState;
  if (daysToEnd < 0 || paidDays >= client.cycle_days) state = 'a_remettre';
  else if (lateDays > 0) state = 'en_retard';
  else if (paidDays > expectedDays) state = 'en_avance';
  else state = 'a_jour';

  return { client, cycleEnd, paidInCycle, paidDays, expectedDays, lateDays, daysToEnd, commission, payoutDue, state };
}

export interface Overview {
  totals: Totals;
  clientCount: number;
  paidTodayCount: number;
  /** Du plus en retard au moins en retard */
  late: ClientStatus[];
  /** Cycles terminés ou qui se terminent dans `soonDays` jours, du plus urgent au moins urgent */
  payoutsSoon: ClientStatus[];
}

export function overview(
  clients: Client[],
  payments: Payment[],
  today: string,
  soonDays = 3
): Overview {
  const active = alive(clients);
  const statuses = active.map((c) => clientStatus(c, payments, today));
  return {
    totals: totals(payments, today),
    clientCount: active.length,
    paidTodayCount: paidOn(active, payments, today).length,
    late: statuses.filter((s) => s.state === 'en_retard').sort((a, b) => b.lateDays - a.lateDays),
    payoutsSoon: statuses
      .filter((s) => s.paidInCycle > 0 && (s.state === 'a_remettre' || s.daysToEnd <= soonDays))
      .sort((a, b) => a.daysToEnd - b.daysToEnd),
  };
}

/** Total des commissions encaissées sur des remises, sur une période. */
export function commissions(payouts: Payout[], from: string, to: string): number {
  return alive(payouts)
    .filter((p) => p.paid_on >= from && p.paid_on <= to)
    .reduce((s, p) => s + p.commission, 0);
}

export type CellState = 'paid' | 'late' | 'today' | 'future';

export interface CycleCell {
  /** Numéro de la mise (1 à cycle_days) */
  n: number;
  day: string;
  state: CellState;
}

/**
 * La « carte » du client, comme sur le carnet papier : une case par jour du cycle.
 * Les versements cochent les cases dans l'ordre (un versement de 3 mises coche 3 cases).
 */
export function cycleCard(client: Client, payments: Payment[], today: string): CycleCell[] {
  const s = clientStatus(client, payments, today);
  return Array.from({ length: client.cycle_days }, (_, i) => {
    const n = i + 1;
    const day = addDays(client.cycle_start, i);
    let state: CellState;
    if (n <= s.paidDays) state = 'paid';
    else if (day < today) state = 'late';
    else if (day === today) state = 'today';
    else state = 'future';
    return { n, day, state };
  });
}
