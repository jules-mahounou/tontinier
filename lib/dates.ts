/** Jours au format « AAAA-MM-JJ », en date locale du téléphone. */

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDayKey(s: string): boolean {
  if (!DAY_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parse(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, n: number): string {
  const d = parse(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** Nombre de jours de `from` à `to` (négatif si `to` est avant). */
export function diffDays(from: string, to: string): number {
  // En UTC : insensible aux changements d'heure
  const utc = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** Lundi de la semaine du jour donné. */
export function startOfWeek(key: string): string {
  const dow = parse(key).getDay(); // 0 = dimanche
  return addDays(key, -((dow + 6) % 7));
}

export function startOfMonth(key: string): string {
  return `${key.slice(0, 8)}01`;
}
