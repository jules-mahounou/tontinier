import { isDayKey } from './dates';

/**
 * Validation côté app — mêmes règles que les contraintes SQL
 * (supabase/migrations). Le serveur reste le dernier rempart : ceci sert à
 * donner un message clair AVANT d'enregistrer, et à ne jamais stocker en local
 * une ligne que le serveur refuserait (elle bloquerait la synchro).
 */

export const LIMITS = {
  nameMax: 80,
  noteMax: 500,
  dailyAmountMax: 10_000_000,
  paymentMax: 100_000_000,
  payoutMax: 1_000_000_000,
  cycleDaysMin: 1,
  cycleDaysMax: 366,
} as const;

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

/** Supprime les caractères de contrôle et les espaces superflus. */
export function cleanText(s: string): string {
  return s.replace(/[\u0000-\u001F\u007F​-‏‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function parseName(input: string): Result<string> {
  const v = cleanText(input);
  if (v.length === 0) return { ok: false, error: 'Le nom est obligatoire.' };
  if (v.length > LIMITS.nameMax) return { ok: false, error: `Le nom est trop long (${LIMITS.nameMax} caractères max).` };
  return { ok: true, value: v };
}

/** Téléphone facultatif : chiffres et espaces, « + » au début autorisé. */
export function parsePhone(input: string): Result<string | null> {
  const v = cleanText(input);
  if (v === '') return { ok: true, value: null };
  if (!/^\+?[0-9 ]{6,20}$/.test(v)) return { ok: false, error: 'Numéro de téléphone invalide.' };
  return { ok: true, value: v };
}

export function parseNote(input: string): Result<string> {
  const v = cleanText(input);
  if (v.length > LIMITS.noteMax) return { ok: false, error: `Note trop longue (${LIMITS.noteMax} caractères max).` };
  return { ok: true, value: v };
}

/** Montant en FCFA : entier strictement positif. Accepte « 1 500 », « 1.500 ». */
export function parseAmount(input: string | number, max: number): Result<number> {
  const raw = typeof input === 'number' ? String(input) : input.replace(/[\s.  ]/g, '');
  if (!/^\d+$/.test(raw)) return { ok: false, error: 'Montant invalide (nombre entier en FCFA).' };
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n <= 0) return { ok: false, error: 'Le montant doit être supérieur à 0.' };
  if (n > max) return { ok: false, error: 'Montant trop élevé.' };
  return { ok: true, value: n };
}

export function parseCycleDays(input: string | number): Result<number> {
  const n = Number(input);
  if (!Number.isInteger(n) || n < LIMITS.cycleDaysMin || n > LIMITS.cycleDaysMax) {
    return { ok: false, error: `Durée du cycle invalide (${LIMITS.cycleDaysMin} à ${LIMITS.cycleDaysMax} jours).` };
  }
  return { ok: true, value: n };
}

export function parseDay(input: string): Result<string> {
  return isDayKey(input) ? { ok: true, value: input } : { ok: false, error: 'Date invalide.' };
}

export function isUuid(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
}
