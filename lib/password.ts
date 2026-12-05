/**
 * Règles du mot de passe (identiques aux réglages Supabase recommandés dans
 * SECURITY.md) : 12 caractères minimum, au moins une lettre et un chiffre.
 * 72 octets max : au-delà, bcrypt (utilisé par Supabase) ignore la suite.
 */

export const PASSWORD_MIN = 12;
const PASSWORD_MAX_BYTES = 72;

export function passwordProblem(pw: string): string | null {
  if (pw.length < PASSWORD_MIN) return `Au moins ${PASSWORD_MIN} caractères.`;
  if (new TextEncoder().encode(pw).length > PASSWORD_MAX_BYTES) return 'Mot de passe trop long.';
  if (!/[A-Za-zÀ-ÿ]/.test(pw) || !/\d/.test(pw)) return 'Mélangez des lettres et des chiffres.';
  return null;
}

export function isValidEmail(email: string): boolean {
  const e = email.trim();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
}
