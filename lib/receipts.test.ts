import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase/client', () => ({ supabase: {}, AUTH_STORAGE_KEY: 'test' }));

const { db } = await import('./local-db');
const store = await import('./store');
const r = await import('./receipts');

const U = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

beforeEach(async () => {
  await Promise.all([db.clients.clear(), db.receipt_links.clear()]);
});

describe('reçus QR', () => {
  it('tire des jetons base64url de 32 caractères, tous différents', () => {
    const set = new Set(Array.from({ length: 500 }, r.newToken));
    expect(set.size).toBe(500);
    for (const t of set) expect(t).toMatch(r.TOKEN_RE);
    expect([...set][0]).toHaveLength(32);
  });

  it('construit le lien sans jamais y mettre autre chose que le jeton et un id valide', () => {
    const t = r.newToken();
    expect(r.receiptUrl(t, '33333333-3333-4333-8333-333333333333', 'https://tontine.momoly.site')).toBe(
      `https://tontine.momoly.site/recu?t=${t}&p=33333333-3333-4333-8333-333333333333`
    );
    expect(r.receiptUrl(t, 'pas-un-id', 'https://x.test')).toBe(`https://x.test/recu?t=${t}`);
  });

  it('réutilise le lien actif, le renouvelle sur demande', async () => {
    const c = await store.addClient(U, { full_name: 'Awa', daily_amount: 500 });
    if (!c.ok) throw new Error();
    const a = await r.ensureReceiptLink(U, c.value.id);
    expect(a.synced).toBe(0);
    expect((await r.ensureReceiptLink(U, c.value.id)).token).toBe(a.token);
    const b = await r.renewReceiptLink(U, c.value.id);
    expect(b.token).not.toBe(a.token);
    expect((await db.receipt_links.get(a.id))?.revoked_at).toBeTruthy();
  });

  it("refuse le client d'un autre collecteur", async () => {
    const c = await store.addClient(OTHER, { full_name: 'Koffi', daily_amount: 500 });
    if (!c.ok) throw new Error();
    await expect(r.ensureReceiptLink(U, c.value.id)).rejects.toThrow();
  });
});
