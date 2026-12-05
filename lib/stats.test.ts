import { describe, expect, it } from 'vitest';
import { clientStatus, commissions, overview, totals } from './stats';
import type { Client, Payment, Payout } from './types';

const T = '2026-12-01T00:00:00.000Z';
const client = (id: string, over: Partial<Client> = {}): Client => ({
  id, collector_id: 'u', full_name: id, phone: null, daily_amount: 500, cycle_days: 31,
  cycle_start: '2026-12-01', note: '', created_at: T, updated_at: T, deleted_at: null, ...over,
});
let n = 0;
const pay = (client_id: string, amount: number, paid_on: string, deleted = false): Payment => ({
  id: `p${n++}`, collector_id: 'u', client_id, amount, paid_on, note: '',
  created_at: T, updated_at: T, deleted_at: deleted ? T : null,
});

describe('totals', () => {
  it('additionne jour, semaine (depuis lundi) et mois, sans les supprimés', () => {
    // 2026-12-09 est un mercredi ; le lundi est le 7
    const p = [
      pay('a', 500, '2026-12-09'), pay('b', 1000, '2026-12-09'), pay('a', 500, '2026-12-07'),
      pay('a', 500, '2026-12-06'), pay('a', 500, '2026-11-30'), pay('a', 9999, '2026-12-09', true),
      pay('a', 500, '2026-12-10'), // dans le futur : ignoré
    ];
    expect(totals(p, '2026-12-09')).toEqual({ today: 1500, week: 2000, month: 2500 });
  });
});

describe('clientStatus', () => {
  it('à jour quand les mises couvrent les jours écoulés', () => {
    const s = clientStatus(client('a'), [pay('a', 1500, '2026-12-01')], '2026-12-03');
    expect(s).toMatchObject({ paidDays: 3, expectedDays: 3, lateDays: 0, state: 'a_jour', cycleEnd: '2026-12-31' });
  });

  it('en retard : compte les mises manquantes', () => {
    const s = clientStatus(client('a'), [pay('a', 500, '2026-12-01')], '2026-12-05');
    expect(s).toMatchObject({ paidDays: 1, expectedDays: 5, lateDays: 4, state: 'en_retard' });
  });

  it('un versement partiel ne compte pas une mise entière', () => {
    const s = clientStatus(client('a'), [pay('a', 700, '2026-12-01')], '2026-12-02');
    expect(s.paidDays).toBe(1);
    expect(s.lateDays).toBe(1);
  });

  it('en avance quand il a payé plusieurs jours d\'un coup', () => {
    const s = clientStatus(client('a'), [pay('a', 5000, '2026-12-01')], '2026-12-02');
    expect(s.state).toBe('en_avance');
  });

  it('à remettre en fin de cycle, avec la commission d\'une mise', () => {
    const s = clientStatus(client('a'), [pay('a', 15500, '2026-12-01')], '2026-12-31');
    expect(s).toMatchObject({ paidDays: 31, state: 'a_remettre', commission: 500, payoutDue: 15000 });
  });

  it('ignore les versements d\'un cycle précédent', () => {
    const s = clientStatus(client('a', { cycle_start: '2026-12-10' }), [pay('a', 5000, '2026-12-05')], '2026-12-10');
    expect(s.paidInCycle).toBe(0);
  });

  it('cycle pas encore commencé : rien d\'attendu', () => {
    const s = clientStatus(client('a', { cycle_start: '2026-12-20' }), [], '2026-12-10');
    expect(s).toMatchObject({ expectedDays: 0, lateDays: 0, state: 'a_jour' });
  });
});

describe('overview', () => {
  it('résume la journée et trie retards et remises', () => {
    const clients = [
      client('a'),
      client('b'),
      client('c', { cycle_start: '2026-11-08' }), // finit le 08/12
      client('d', { deleted_at: T }),
    ];
    const payments = [
      pay('a', 2500, '2026-12-05'),
      pay('b', 500, '2026-12-01'),
      pay('c', 14000, '2026-11-08'),
      pay('d', 500, '2026-12-05'),
    ];
    const o = overview(clients, payments, '2026-12-05');
    expect(o.clientCount).toBe(3);
    expect(o.paidTodayCount).toBe(1);
    expect(o.totals.today).toBe(3000);
    // c a payé ses 28 mises (14 000 F) : à jour, mais son cycle finit dans 3 jours
    expect(o.late.map((s) => s.client.id)).toEqual(['b']);
    expect(o.payoutsSoon.map((s) => s.client.id)).toEqual(['c']);
  });
});

describe('commissions', () => {
  it('additionne les commissions de la période', () => {
    const p = (amount: number, commission: number, paid_on: string): Payout => ({
      id: paid_on, collector_id: 'u', client_id: 'a', amount, commission, paid_on, cycle_start: '2026-11-01',
      note: '', created_at: T, updated_at: T, deleted_at: null,
    });
    expect(commissions([p(15000, 500, '2026-12-01'), p(30000, 1000, '2026-12-15'), p(1, 7, '2026-11-30')], '2026-12-01', '2026-12-31')).toBe(1500);
  });
});

describe('cycleCard', () => {
  it('coche les cases dans l\'ordre, puis retards, jour et à venir', async () => {
    const { cycleCard } = await import('./stats');
    const cells = cycleCard(client('a', { cycle_days: 6 }), [pay('a', 1000, '2026-12-01')], '2026-12-04');
    expect(cells.map((c) => c.state)).toEqual(['paid', 'paid', 'late', 'today', 'future', 'future']);
    expect(cells[5]).toMatchObject({ n: 6, day: '2026-12-06' });
  });
});
