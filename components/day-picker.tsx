'use client';

import { useMemo, useState, memo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, dayKey, diffDays } from '@/lib/dates';
import { formatDayShort, formatFCFA, plural } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Calendrier de reprise du carnet papier.
 * - « Période » : touchez le premier jour puis le dernier, tous les jours entre eux sont cochés.
 * - « Jour par jour » : chaque toucher coche ou décoche un jour.
 * Seuls les jours du cycle en cours, jusqu'à aujourd'hui, sont sélectionnables.
 * Jour coché : rond orange très transparent, tamponné d'un point orange.
 */

type Mode = 'periode' | 'jour';
const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

const monthOf = (key: string) => key.slice(0, 7); // AAAA-MM
function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const s = new Date(y, m - 1, 15).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
/** Cases du mois, semaine du lundi au dimanche (null = case vide). */
function monthCells(month: string): (string | null)[] {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const offset = (first.getDay() + 6) % 7;
  const count = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = Array(offset).fill(null);
  for (let d = 1; d <= count; d++) cells.push(`${month}-${String(d).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  return cells;
}
function between(a: string, b: string): string[] {
  const [from, to] = a <= b ? [a, b] : [b, a];
  return Array.from({ length: diffDays(from, to) + 1 }, (_, i) => addDays(from, i));
}

export const DayPicker = memo(function DayPicker({
  min,
  max,
  value,
  onChange,
  dailyAmount,
  maxCount,
}: {
  min: string;
  max: string;
  value: string[];
  onChange: (days: string[]) => void;
  dailyAmount: number;
  maxCount: number;
}) {
  const [mode, setMode] = useState<Mode>('periode');
  const [anchor, setAnchor] = useState<string | null>(null);
  const [month, setMonth] = useState(monthOf(min));
  const [warning, setWarning] = useState('');
  const selected = useMemo(() => new Set(value), [value]);
  const inBounds = (d: string) => d >= min && d <= max;

  const commit = (next: Set<string>) => {
    const sorted = [...next].filter(inBounds).sort();
    if (sorted.length > maxCount) {
      setWarning(`Un cycle compte ${maxCount} jours au maximum.`);
      onChange(sorted.slice(0, maxCount));
    } else {
      setWarning('');
      onChange(sorted);
    }
  };

  const tap = (d: string) => {
    if (!inBounds(d)) return;
    if (mode === 'jour') {
      const next = new Set(selected);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      commit(next);
      return;
    }
    if (!anchor) {
      setAnchor(d);
      return;
    }
    commit(new Set([...selected, ...between(anchor, d)]));
    setAnchor(null);
  };

  const preset = (to: string | null) => {
    setAnchor(null);
    commit(to && to >= min ? new Set(between(min, to)) : new Set());
  };

  const yesterday = addDays(max, -1);
  const first = value[0];
  const last = value[value.length - 1];

  return (
    <div className="space-y-3">
      {/* Mode : deux boutons collés */}
      <div className="row" role="radiogroup" aria-label="Mode de sélection">
        {(
          [
            ['periode', 'Période'],
            ['jour', 'Jour par jour'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={mode === id}
            onClick={() => {
              setMode(id);
              setAnchor(null);
            }}
            className={cn(
              'rc h-10 text-sm font-semibold transition-colors',
              mode === id ? 'bg-foreground text-background' : 'text-muted-foreground'
            )}
            style={mode === id ? undefined : { background: 'var(--field)' }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-4 sm:flex-row">
        {/* Raccourcis (colonne sur ordinateur, ligne sur téléphone) */}
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 [scrollbar-width:none] sm:mx-0 sm:w-36 sm:shrink-0 sm:flex-col sm:overflow-visible sm:px-0">
          <PresetButton onClick={() => preset(max)}>Jusqu’à aujourd’hui</PresetButton>
          {yesterday >= min && <PresetButton onClick={() => preset(yesterday)}>Jusqu’à hier</PresetButton>}
          <PresetButton onClick={() => preset(null)}>Tout effacer</PresetButton>
        </div>

        {/* Mois : un sur téléphone, deux sur ordinateur */}
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex items-center justify-between">
            <NavButton label="Mois précédent" onClick={() => setMonth(shiftMonth(month, -1))}>
              <ChevronLeft className="h-4 w-4" />
            </NavButton>
            <NavButton label="Mois suivant" onClick={() => setMonth(shiftMonth(month, 1))}>
              <ChevronRight className="h-4 w-4" />
            </NavButton>
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            {[month, shiftMonth(month, 1)].map((mo, i) => (
              <Month
                key={mo}
                month={mo}
                className={i === 1 ? 'hidden sm:block' : undefined}
                selected={selected}
                anchor={anchor}
                inBounds={inBounds}
                today={dayKey()}
                onTap={tap}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Résumé */}
      <div className="tile flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            {value.length ? `${plural(value.length, 'mise')} · ${formatFCFA(value.length * dailyAmount)}` : 'Aucun jour coché'}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {anchor
              ? `Début : ${formatDayShort(anchor)}. Touchez le dernier jour payé.`
              : value.length
                ? `${formatDayShort(first)} → ${formatDayShort(last)}${value.length < diffDays(first, last) + 1 ? ', avec des jours décochés' : ''}`
                : mode === 'periode'
                  ? 'Touchez le premier jour payé, puis le dernier.'
                  : 'Touchez un jour pour le cocher ou le décocher.'}
          </p>
        </div>
      </div>
      {warning && <p className="text-xs font-medium text-destructive">{warning}</p>}
    </div>
  );
});

function Month({
  month,
  className,
  selected,
  anchor,
  inBounds,
  today,
  onTap,
}: {
  month: string;
  className?: string;
  selected: Set<string>;
  anchor: string | null;
  inBounds: (d: string) => boolean;
  today: string;
  onTap: (d: string) => void;
}) {
  const cells = monthCells(month);
  return (
    <div className={className}>
      <p className="mb-2 text-center text-sm font-bold text-foreground">{monthLabel(month)}</p>
      <div className="grid grid-cols-7 text-center text-[11px] font-medium text-muted-foreground">
        {WEEKDAYS.map((w, i) => (
          <span key={i} className="pb-1">
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const on = selected.has(d);
          const col = i % 7;
          // Bande continue entre jours cochés voisins de la même semaine
          const left = on && col > 0 && selected.has(addDays(d, -1));
          const right = on && col < 6 && selected.has(addDays(d, 1));
          const enabled = inBounds(d);
          return (
            <div
              key={d}
              className={cn(
                'flex h-10 items-center justify-center',
                (left || right) && 'bg-primary/[0.06]',
                left && !right && 'rounded-r-full',
                right && !left && 'rounded-l-full'
              )}
            >
              <button
                type="button"
                disabled={!enabled}
                onClick={() => onTap(d)}
                aria-pressed={on}
                aria-label={`${formatDayShort(d)}${on ? ', coché' : ''}`}
                className={cn(
                  'relative flex h-9 w-9 items-center justify-center rounded-full text-sm transition-colors',
                  enabled ? 'text-foreground active:scale-95' : 'text-muted-foreground/35',
                  on && 'bg-primary/[0.08] font-semibold',
                  anchor === d && 'ring-2 ring-primary',
                  d === today && !on && 'font-bold text-primary'
                )}
              >
                {Number(d.slice(8))}
                {on && <span aria-hidden className="absolute bottom-1 h-1 w-1 rounded-full bg-primary" />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PresetButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="shrink-0 rounded-full px-3.5 py-2 text-left text-sm font-medium text-foreground transition-colors active:bg-foreground/10 sm:rounded-xl"
      style={{ background: 'var(--field)' }}
    >
      {children}
    </button>
  );
}

function NavButton({ children, onClick, label }: { children: React.ReactNode; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground"
      style={{ background: 'var(--field)' }}
    >
      {children}
    </button>
  );
}
