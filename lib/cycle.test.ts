import { describe, expect, it } from 'vitest';
import { cycleEnd, dailyFromTarget, presetDays, presetOf } from './cycle';

describe('durée du cycle', () => {
  it('compte les mois en vrais mois de calendrier', () => {
    expect(presetDays('m1', '2026-01-05')).toBe(31); // 5 janv. → 4 févr.
    expect(presetDays('m1', '2026-02-05')).toBe(28); // 5 févr. → 4 mars
    expect(presetDays('m3', '2026-01-05')).toBe(90); // → 4 avril
    expect(presetDays('m6', '2026-01-01')).toBe(181);
    expect(presetDays('y1', '2026-01-01')).toBe(365);
    expect(presetDays('y1', '2027-06-01')).toBe(366); // traverse le 29 févr. 2028
    expect(presetDays('d31', '2026-02-01')).toBe(31);
  });

  it('fin de mois : le 31 janvier + 1 mois s’arrête fin février', () => {
    expect(presetDays('m1', '2026-01-31')).toBe(28); // → 28 févr. (exclu) : 31 janv. … 27 févr.
  });

  it('fin du cycle', () => {
    expect(cycleEnd('2026-01-05', 90)).toBe('2026-04-04');
  });

  it('retrouve la durée choisie pour un cycle existant', () => {
    expect(presetOf(31, '2026-02-05')).toBe('d31');
    expect(presetOf(90, '2026-01-05')).toBe('m3');
    expect(presetOf(45, '2026-01-05')).toBe('custom');
  });

  it('objectif total → mise par jour arrondie au franc supérieur', () => {
    expect(dailyFromTarget(100_000, 90)).toEqual({ daily: 1112, reached: 100_080 });
    expect(dailyFromTarget(15_500, 31)).toEqual({ daily: 500, reached: 15_500 });
    expect(dailyFromTarget(0, 31)).toBeNull();
  });
});
