import { beforeEach, describe, expect, it } from 'vitest';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
});

const { setPin, verifyPin, hasPin, isUnlockedToday, isWeakPin, isValidPinFormat, MAX_PIN_ATTEMPTS } =
  await import('./pin');

describe('code PIN', () => {
  beforeEach(() => store.clear());

  it('format : exactement 5 chiffres', () => {
    expect(isValidPinFormat('48213')).toBe(true);
    for (const bad of ['4821', '482130', '48a13', '']) expect(isValidPinFormat(bad)).toBe(false);
  });

  it('refuse les codes évidents', () => {
    for (const weak of ['11111', '12345', '54321', '00000']) expect(isWeakPin(weak)).toBe(true);
    expect(isWeakPin('48213')).toBe(false);
  });

  it("n'est jamais stocké en clair", async () => {
    await setPin('u1', '48213');
    expect([...store.values()].join('')).not.toContain('48213');
    expect(hasPin('u1')).toBe(true);
  });

  it('bon code : déverrouille pour la journée', async () => {
    await setPin('u1', '48213');
    expect(isUnlockedToday('u1')).toBe(false);
    expect(await verifyPin('u1', '48213')).toEqual({ ok: true });
    expect(isUnlockedToday('u1')).toBe(true);
  });

  it('PIN propre à chaque utilisateur', async () => {
    await setPin('u1', '48213');
    await setPin('u2', '97531');
    expect((await verifyPin('u1', '97531')).ok).toBe(false);
    expect((await verifyPin('u2', '97531')).ok).toBe(true);
  });

  it(`efface le PIN après ${MAX_PIN_ATTEMPTS} erreurs`, async () => {
    await setPin('u1', '48213');
    for (let i = 1; i < MAX_PIN_ATTEMPTS; i++) {
      expect(await verifyPin('u1', '00001')).toEqual({ ok: false, remaining: MAX_PIN_ATTEMPTS - i, locked: false });
    }
    expect(await verifyPin('u1', '00001')).toEqual({ ok: false, remaining: 0, locked: true });
    expect(hasPin('u1')).toBe(false);
  }, 20_000); // 6 hachages PBKDF2 volontairement lents : marge pour une machine chargée

  it('un succès remet le compteur d’erreurs à zéro', async () => {
    await setPin('u1', '48213');
    await verifyPin('u1', '00001');
    await verifyPin('u1', '48213');
    expect(await verifyPin('u1', '00001')).toMatchObject({ remaining: MAX_PIN_ATTEMPTS - 1 });
  });
});
