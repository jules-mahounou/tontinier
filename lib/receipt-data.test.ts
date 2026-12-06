import { describe, expect, it } from 'vitest';
import { parseReceipt } from './receipt-data';

const ok = {
  ok: true,
  today: '2026-12-06',
  collector: { full_name: 'Jean', business_name: 'Tontine Espoir', phone: '+229 01 00 00 00', receipt_note: '<b>Merci</b>' },
  client: { full_name: 'Awa', daily_amount: '500', cycle_days: 31, cycle_start: '2026-12-01' },
  payment: { amount: 1000, paid_on: '2026-12-06', created_at: '2026-12-06T10:00:00Z' },
  payments: [{ amount: 500, paid_on: '2026-12-01' }, { amount: -5, paid_on: '2026-12-02' }, { amount: 500, paid_on: 'demain' }],
  payouts: [{ amount: 15000, commission: 500, paid_on: '2026-11-30' }],
};

describe('parseReceipt', () => {
  it('lit une réponse valide et écarte les lignes douteuses', () => {
    const r = parseReceipt(ok);
    expect(r?.client).toMatchObject({ full_name: 'Awa', daily_amount: 500, cycle_days: 31 });
    expect(r?.payments).toHaveLength(1);
    expect(r?.payment).toEqual({ amount: 1000, paid_on: '2026-12-06' });
    // Le texte reste du texte : React l'échappe à l'affichage
    expect(r?.collector.receipt_note).toBe('<b>Merci</b>');
  });

  it('refuse les réponses introuvables ou incomplètes', () => {
    expect(parseReceipt({ ok: false })).toBeNull();
    expect(parseReceipt(null)).toBeNull();
    expect(parseReceipt({ ...ok, client: { ...ok.client, daily_amount: 0 } })).toBeNull();
    expect(parseReceipt({ ...ok, today: 'hier' })).toBeNull();
  });
});
