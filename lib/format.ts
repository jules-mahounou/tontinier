/** « 12 500 F » */
export function formatFCFA(n: number): string {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n)} F`;
}

/** Montant compact pour les petites cases : « 12,5 k F » */
export function formatFCFACompact(n: number): string {
  if (Math.abs(n) < 100_000) return formatFCFA(n);
  return `${new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(n)} F`;
}

const at = (key: string) => new Date(`${key}T12:00:00`);

/** « samedi 5 décembre » */
export function formatDayLong(key: string): string {
  return at(key).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** « 5 déc. » */
export function formatDayShort(key: string): string {
  return at(key).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

/** « 1 mise », « 3 mises » */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${new Intl.NumberFormat('fr-FR').format(n)} ${Math.abs(n) > 1 ? many : one}`;
}

/** Initiales pour l'avatar : « Awa Houénou » → « AH » */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

/** Comparaison sans accents ni majuscules, pour la recherche. */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
