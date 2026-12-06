import { addDays, diffDays, isDayKey } from './dates';

/**
 * Durée d'un cycle : le collecteur raisonne en « 1 mois », « 3 mois », « 1 an » ;
 * la base enregistre un nombre de jours. Les mois sont comptés en vrais mois de
 * calendrier à partir du jour de début (du 5 janvier au 4 avril = 3 mois = 90 jours).
 */

export const MAX_CYCLE_DAYS = 366;

export type DurationPreset = 'd31' | 'm1' | 'm2' | 'm3' | 'm6' | 'y1' | 'custom';

export const DURATION_PRESETS: { id: DurationPreset; label: string }[] = [
  { id: 'd31', label: '31 jours' },
  { id: 'm1', label: '1 mois' },
  { id: 'm2', label: '2 mois' },
  { id: 'm3', label: '3 mois' },
  { id: 'm6', label: '6 mois' },
  { id: 'y1', label: '1 an' },
  { id: 'custom', label: 'Autre' },
];

const MONTHS: Partial<Record<DurationPreset, number>> = { m1: 1, m2: 2, m3: 3, m6: 6, y1: 12 };

/** Jour qui suit la fin : même quantième, `months` mois plus tard (borné à la fin du mois). */
function addMonths(start: string, months: number): string {
  const [y, m, d] = start.split('-').map(Number);
  const target = new Date(y, m - 1 + months, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d, last));
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
}

/** Nombre de jours d'un cycle selon la durée choisie et le jour de début. */
export function presetDays(preset: Exclude<DurationPreset, 'custom'>, start: string): number {
  if (preset === 'd31') return 31;
  if (!isDayKey(start)) return 0;
  const days = diffDays(start, addMonths(start, MONTHS[preset]!));
  return Math.min(days, MAX_CYCLE_DAYS);
}

/** Retrouve la durée « toute faite » qui correspond à un cycle existant (sinon « Autre »). */
export function presetOf(days: number, start: string): DurationPreset {
  if (days === 31) return 'd31';
  for (const p of ['m1', 'm2', 'm3', 'm6', 'y1'] as const) if (presetDays(p, start) === days) return p;
  return 'custom';
}

export function cycleEnd(start: string, days: number): string {
  return addDays(start, days - 1);
}

/**
 * Objectif total → mise par jour (entière, arrondie au franc supérieur pour atteindre l'objectif).
 * Renvoie aussi le total réellement atteint avec cette mise.
 */
export function dailyFromTarget(target: number, days: number): { daily: number; reached: number } | null {
  if (!(target > 0) || !(days > 0)) return null;
  const daily = Math.ceil(target / days);
  return { daily, reached: daily * days };
}
