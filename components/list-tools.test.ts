import { describe, expect, it } from 'vitest';
import { matches } from './list-tools';

describe('recherche dans les listes', () => {
  it('sans accents ni majuscules, sur plusieurs champs', () => {
    expect(matches('ismael', 'Ismaël Adjovi')).toBe(true);
    expect(matches('ADJ', 'Ismaël Adjovi')).toBe(true);
    expect(matches('marché', null, 'Marche Dantokpa')).toBe(true);
    expect(matches('koffi', 'Awa')).toBe(false);
  });
  it('numéros : chiffres seulement, espaces ignorés', () => {
    expect(matches('97 00', 'Awa', '+229 01 97 00 01 03')).toBe(true);
    expect(matches('9700', 'Awa', '+229 01 97 00 01 03')).toBe(true);
  });
  it('recherche vide : tout passe', () => {
    expect(matches('  ', 'x')).toBe(true);
  });
});
