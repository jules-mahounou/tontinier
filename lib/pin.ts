'use client';

import { dayKey } from './dates';

/**
 * Code PIN d'accès rapide (5 chiffres), propre à chaque téléphone.
 *
 * - Différent du mot de passe : le mot de passe ouvre le compte, le PIN
 *   déverrouille l'app une fois par jour sur CE téléphone.
 * - Jamais stocké en clair : PBKDF2-SHA256 (210 000 itérations) + sel aléatoire.
 * - Vérifié localement : fonctionne hors ligne.
 * - 5 erreurs consécutives → le PIN est effacé et le collecteur doit se reconnecter
 *   avec son email et son mot de passe.
 */

export const PIN_LENGTH = 5;
export const MAX_PIN_ATTEMPTS = 5;
const ITERATIONS = 210_000;

interface StoredPin {
  v: 1;
  salt: string; // base64
  hash: string; // base64
  iterations: number;
}

const pinKey = (uid: string) => `tontinier:pin:${uid}`;
const unlockedKey = (uid: string) => `tontinier:unlocked:${uid}`;
const failsKey = (uid: string) => `tontinier:pinFails:${uid}`;

const b64 = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf instanceof Uint8Array ? buf : new Uint8Array(buf))));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* stockage indisponible */
  }
}

export function isValidPinFormat(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

/** Refuse les codes trop évidents (11111, 12345, 54321…). */
export function isWeakPin(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin)) return true;
  const digits = pin.split('').map(Number);
  const asc = digits.every((d, i) => i === 0 || d === digits[i - 1] + 1);
  const desc = digits.every((d, i) => i === 0 || d === digits[i - 1] - 1);
  return asc || desc;
}

async function derive(pin: string, salt: Uint8Array, iterations: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  return crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    256
  );
}

export function hasPin(uid: string): boolean {
  return read(pinKey(uid)) !== null;
}

export async function setPin(uid: string, pin: string): Promise<void> {
  if (!isValidPinFormat(pin)) throw new Error(`Le code doit contenir ${PIN_LENGTH} chiffres.`);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(pin, salt, ITERATIONS);
  const stored: StoredPin = { v: 1, salt: b64(salt), hash: b64(hash), iterations: ITERATIONS };
  write(pinKey(uid), JSON.stringify(stored));
  write(failsKey(uid), null);
}

export function clearPin(uid: string) {
  write(pinKey(uid), null);
  write(failsKey(uid), null);
  write(unlockedKey(uid), null);
}

/** Comparaison en temps constant. */
function equalBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; remaining: number; locked: boolean };

export async function verifyPin(uid: string, pin: string): Promise<VerifyResult> {
  const raw = read(pinKey(uid));
  if (!raw) return { ok: false, remaining: 0, locked: true };
  const stored = JSON.parse(raw) as StoredPin;
  const hash = new Uint8Array(await derive(pin, unb64(stored.salt), stored.iterations));
  if (equalBytes(hash, unb64(stored.hash))) {
    write(failsKey(uid), null);
    markUnlocked(uid);
    return { ok: true };
  }
  const fails = Number(read(failsKey(uid)) ?? 0) + 1;
  write(failsKey(uid), String(fails));
  const remaining = Math.max(0, MAX_PIN_ATTEMPTS - fails);
  if (remaining === 0) clearPin(uid);
  return { ok: false, remaining, locked: remaining === 0 };
}

/** Déverrouillé pour la journée en cours (date locale). */
export function markUnlocked(uid: string) {
  write(unlockedKey(uid), dayKey());
}

export function isUnlockedToday(uid: string): boolean {
  return read(unlockedKey(uid)) === dayKey();
}

export function lock(uid: string) {
  write(unlockedKey(uid), null);
}
