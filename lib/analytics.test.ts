import { describe, expect, it } from 'vitest';
import {
  change,
  clientGaps,
  collectionRate,
  dailySeries,
  expectedBetween,
  holdings,
  monthToDate,
  rollingWindow,
  upcomingRecipients,
  weekBars,
} from './analytics';
import type { Client, Payment, Payout } from './types';

const T = '2026-12-01T00:00:00.000Z';
const client = (id: string, over: Partial<Client> = {}): Client => ({
  id, collector_id: 'u', full_name: id, phone: null, daily_amount: 500, cycle_days: 31,
  cycle_start: '2026-12-01', note: '', created_at: T, updated_at: T, deleted_at: null, ...over,
});
let n = 0;
const pay = (client_id: string, amount: number, paid_on: string, deleted = false): Payment => ({
  id: `p${n++}`, collector_id: 'u', client_id, amount, paid_on, note: '', created_at: T, updated_at: T, deleted_at: deleted ? T : null,
});
const out = (amount: number, commission: number, paid_on: string): Payout => ({
  id: `o${n++}`, collector_id: 'u', client_id: 'a', amount, commission, paid_on, cycle_start: '2026-11-01', note: '', created_at: T, updated_at: T, deleted_at: null,
});

describe('séries et comparaisons', () => {
  it('série jour par jour avec les jours vides à 0, sans les annulés', () => {
    const s = dailySeries([pay('a', 500, '2026-12-02'), pay('b', 300, '2026-12-02'), pay('a', 999, '2026-12-03', true)], '2026-12-01', '2026-12-03');
    expect(s).toEqual([
      { day: '2026-12-01', amount: 0 },
      { day: '2026-12-02', amount: 800 },
      { day: '2026-12-03', amount: 0 },
    ]);
  });

  it('variation : null sans période de comparaison', () => {
    expect(change(150, 100)).toBe(50);
    expect(change(75, 100)).toBe(-25);
    expect(change(100, 0)).toBeNull();
  });

  it('fenêtre glissante comparée à la précédente', () => {
    const w = rollingWindow([pay('a', 1000, '2026-12-10'), pay('a', 500, '2026-12-03')], '2026-12-10', 7);
    expect(w.current).toHaveLength(7);
    expect(w).toMatchObject({ total: 1000, previousTotal: 500, delta: 100 });
  });

  it('mois en cours comparé au même nombre de jours du mois précédent', () => {
    const m = monthToDate([pay('a', 2000, '2026-12-03'), pay('a', 1000, '2026-11-02'), pay('a', 9000, '2026-11-20')], '2026-12-05');
    expect(m).toMatchObject({ total: 2000, previousTotal: 1000, delta: 100 });
  });
});

describe('attendu et taux de collecte', () => {
  it('attendu = mises des cycles en cours, jour par jour', () => {
    const cs = [client('a'), client('b', { daily_amount: 1000, cycle_start: '2026-12-03' }), client('c', { deleted_at: T })];
    expect(expectedBetween(cs, '2026-12-01', '2026-12-04')).toBe(4 * 500 + 2 * 1000);
  });

  it('taux de collecte du mois', () => {
    const r = collectionRate([client('a')], [pay('a', 1000, '2026-12-01')], '2026-12-04');
    expect(r).toMatchObject({ collected: 1000, expected: 2000, rate: 50 });
    expect(r.series.map((x) => x.rate)).toEqual([200, 100, 67, 50]);
  });
});

describe('fonds détenus', () => {
  it('reçu − remis, commissions à part, courbe cumulée', () => {
    const h = holdings([pay('a', 15500, '2026-11-01'), pay('b', 3000, '2026-12-02')], [out(15000, 500, '2026-12-01')], '2026-12-02', 3);
    expect(h).toMatchObject({ collected: 18500, paidOut: 15000, commissions: 500, held: 3500 });
    expect(h.series.map((p) => p.amount)).toEqual([15500, 500, 3500]);
  });
});

describe('semaine, écarts, récipiendaires', () => {
  it('semaine du lundi au dimanche : encaissé jusqu’à aujourd’hui, attendu partout', () => {
    // 2026-12-09 est un mercredi
    const w = weekBars([client('a')], [pay('a', 500, '2026-12-08'), pay('a', 500, '2026-12-11')], '2026-12-09');
    expect(w.map((b) => b.day)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
    expect(w[1]).toMatchObject({ collected: 500, future: false });
    expect(w[2]).toMatchObject({ today: true });
    expect(w[4]).toMatchObject({ collected: 0, future: true, expected: 500 });
  });

  it('écarts attendu / versé, du plus grand retard à la plus grande avance', () => {
    const g = clientGaps(
      [client('retard'), client('avance'), client('pile')],
      [pay('retard', 500, '2026-12-01'), pay('avance', 5000, '2026-12-01'), pay('pile', 2000, '2026-12-01')],
      '2026-12-04'
    );
    expect(g.map((x) => [x.status.client.id, x.gap])).toEqual([
      ['retard', -1500],
      ['pile', 0],
      ['avance', 3000],
    ]);
  });

  it('prochains récipiendaires dans la fenêtre, les plus proches d’abord', () => {
    const cs = [client('loin'), client('bientot', { cycle_start: '2026-11-10' }), client('fini', { cycle_start: '2026-11-01' })];
    const ps = [pay('loin', 500, '2026-12-01'), pay('bientot', 500, '2026-11-10'), pay('fini', 500, '2026-11-01')];
    expect(upcomingRecipients(cs, ps, '2026-12-05').map((s) => s.client.id)).toEqual(['fini', 'bientot']);
  });
});
