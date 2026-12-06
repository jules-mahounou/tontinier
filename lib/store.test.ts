import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase/client', () => ({ supabase: {}, AUTH_STORAGE_KEY: 'test' }));

const { db } = await import('./local-db');
const store = await import('./store');
const { dayKey, addDays } = await import('./dates');

const U = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

beforeEach(async () => {
  await Promise.all([db.clients.clear(), db.payments.clear(), db.payouts.clear(), db.profiles.clear(), db.meta.clear()]);
});

describe('store', () => {
  it('ajoute un client validé, en attente de synchro', async () => {
    const r = await store.addClient(U, { full_name: '  Awa  ', daily_amount: '500' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toMatchObject({ full_name: 'Awa', daily_amount: 500, cycle_days: 31, cycle_start: dayKey() });
    expect(await store.countPending(U)).toBe(1);
  });

  it('refuse les saisies invalides sans rien écrire', async () => {
    expect((await store.addClient(U, { full_name: '', daily_amount: 500 })).ok).toBe(false);
    expect((await store.addClient(U, { full_name: 'B', daily_amount: '-1' })).ok).toBe(false);
    expect(await db.clients.count()).toBe(0);
  });

  it('« marquer payé » enregistre une mise du jour par défaut', async () => {
    const c = await store.addClient(U, { full_name: 'Awa', daily_amount: 500 });
    if (!c.ok) throw new Error();
    const p = await store.recordPayment(U, c.value.id);
    expect(p.ok && p.value).toMatchObject({ amount: 500, paid_on: dayKey() });
  });

  it('refuse un versement dans le futur ou sur le client d\'un autre', async () => {
    const c = await store.addClient(U, { full_name: 'Awa', daily_amount: 500 });
    if (!c.ok) throw new Error();
    expect((await store.recordPayment(U, c.value.id, { paid_on: addDays(dayKey(), 1) })).ok).toBe(false);
    expect((await store.recordPayment(OTHER, c.value.id)).ok).toBe(false);
  });

  it('annulation = suppression logique', async () => {
    const c = await store.addClient(U, { full_name: 'Awa', daily_amount: 500 });
    if (!c.ok) throw new Error();
    const p = await store.recordPayment(U, c.value.id);
    if (!p.ok) throw new Error();
    await store.cancelPayment(U, p.value.id);
    const row = await db.payments.get(p.value.id);
    expect(row?.deleted_at).not.toBeNull();
  });

  it('remise : verse le cycle moins une mise et démarre le cycle suivant', async () => {
    const start = addDays(dayKey(), -30);
    const c = await store.addClient(U, { full_name: 'Awa', daily_amount: 500, cycle_start: start });
    if (!c.ok) throw new Error();
    await store.recordPayment(U, c.value.id, { amount: 15500, paid_on: start });
    const r = await store.recordPayout(U, c.value.id);
    expect(r.ok && r.value).toMatchObject({ amount: 15000, commission: 500, cycle_start: start });
    expect((await db.clients.get(c.value.id))?.cycle_start).toBe(addDays(dayKey(), 1));
    expect((await store.recordPayout(U, c.value.id)).ok).toBe(false);
  });

  it('reprise du carnet papier : une mise par jour coché, datée de ce jour', async () => {
    const start = addDays(dayKey(), -9);
    const days = [start, addDays(start, 1), addDays(start, 3), dayKey()];
    const r = await store.addClientWithHistory(U, { full_name: 'Awa', daily_amount: 500, cycle_start: start, paid_days: [...days, start] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const pays = (await db.payments.where('client_id').equals(r.value.id).toArray()).sort((a, b) => a.paid_on.localeCompare(b.paid_on));
    expect(pays.map((p) => p.paid_on)).toEqual(days);
    expect(pays.every((p) => p.amount === 500 && p.note === 'Report du carnet papier')).toBe(true);
  });

  it('reprise invalide : rien n\'est créé', async () => {
    const start = addDays(dayKey(), -5);
    const bad = [
      { cycle_start: start, paid_days: [addDays(start, -1)] }, // avant le cycle
      { cycle_start: start, paid_days: [addDays(dayKey(), 1)] }, // futur
      { cycle_start: start, paid_days: ['2026-02-30'] },
      { cycle_start: start, cycle_days: 2, paid_days: [start, addDays(start, 1), addDays(start, 2)] }, // trop de jours
    ];
    for (const b of bad) {
      const r = await store.addClientWithHistory(U, { full_name: 'Awa', daily_amount: 500, ...b });
      expect(r.ok).toBe(false);
    }
    expect(await db.clients.count()).toBe(0);
    expect(await db.payments.count()).toBe(0);
  });

  it('profil : informations facultatives nettoyées, numéros vérifiés', async () => {
    const r = await store.updateProfile(U, { full_name: 'Koffi', phone: '0197000000', business_name: '  Tontine  Espoir ', city: '', whatsapp: '+229 01 97 00 00 01' });
    expect(r.ok).toBe(true);
    const p = await db.profiles.get(U);
    expect(p).toMatchObject({ business_name: 'Tontine Espoir', city: null, whatsapp: '+229 01 97 00 00 01', synced: 0 });
    expect((await store.updateProfile(U, { full_name: 'Koffi', phone: '', momo_number: 'abc' })).ok).toBe(false);
    expect((await store.updateProfile(U, { full_name: 'Koffi', phone: '', receipt_note: 'x'.repeat(201) })).ok).toBe(false);
  });

  it('effacement local refusé tant que tout n\'est pas sauvegardé', async () => {
    await store.addClient(U, { full_name: 'Awa', daily_amount: 500 });
    expect((await store.wipeLocal(U)).ok).toBe(false);
    await db.clients.toCollection().modify({ synced: 1 });
    await store.addClient(OTHER, { full_name: 'Autre', daily_amount: 100 });
    expect((await store.wipeLocal(U)).ok).toBe(true);
    expect(await db.clients.count()).toBe(1); // les données de l'autre compte restent
  });
});
