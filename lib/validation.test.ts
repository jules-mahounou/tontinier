import { describe, expect, it } from 'vitest';
import { cleanText, isUuid, parseAmount, parseCycleDays, parseDay, parseName, parsePhone } from './validation';

describe('validation', () => {
  it('nettoie les textes (contrôle, inversions bidi, espaces)', () => {
    expect(cleanText('  Awa \n‮abc\u0000  Koffi ')).toBe('Awa abc Koffi');
  });
  it('nom obligatoire et borné', () => {
    expect(parseName('   ').ok).toBe(false);
    expect(parseName('a'.repeat(81)).ok).toBe(false);
    expect(parseName(' Awa ')).toEqual({ ok: true, value: 'Awa' });
  });
  it('téléphone facultatif mais bien formé', () => {
    expect(parsePhone('')).toEqual({ ok: true, value: null });
    expect(parsePhone('+229 01 97 00 00 00').ok).toBe(true);
    expect(parsePhone('<script>').ok).toBe(false);
  });
  it('montants entiers positifs, séparateurs de milliers acceptés', () => {
    expect(parseAmount('1 500', 1e6)).toEqual({ ok: true, value: 1500 });
    expect(parseAmount('1.500', 1e6)).toEqual({ ok: true, value: 1500 });
    for (const bad of ['0', '-5', '12,5', 'abc', '1e9', '']) expect(parseAmount(bad, 1e6).ok).toBe(false);
    expect(parseAmount('2000000', 1e6).ok).toBe(false);
  });
  it('cycle et dates', () => {
    expect(parseCycleDays(31).ok).toBe(true);
    expect(parseCycleDays(0).ok).toBe(false);
    expect(parseDay('2026-02-30').ok).toBe(false);
    expect(parseDay('2026-12-05').ok).toBe(true);
  });
  it('uuid', () => {
    expect(isUuid(crypto.randomUUID())).toBe(true);
    expect(isUuid('1; drop table')).toBe(false);
  });
});
