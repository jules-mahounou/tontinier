import { describe, expect, it } from 'vitest';
import { isValidEmail, passwordProblem } from './password';

describe('mot de passe', () => {
  it('exige 12 caractères, des lettres et des chiffres', () => {
    expect(passwordProblem('court1')).not.toBeNull();
    expect(passwordProblem('seulementdeslettres')).not.toBeNull();
    expect(passwordProblem('123456789012')).not.toBeNull();
    expect(passwordProblem('tontine2026porto')).toBeNull();
  });
  it('refuse au-delà de 72 octets', () => {
    expect(passwordProblem('a1'.repeat(40))).not.toBeNull();
  });
  it('e-mail', () => {
    expect(isValidEmail('awa@exemple.bj')).toBe(true);
    expect(isValidEmail('awa@exemple')).toBe(false);
    expect(isValidEmail('a b@c.d')).toBe(false);
  });
});
