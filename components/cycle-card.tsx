'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CycleCell } from '@/lib/stats';
import { formatDayShort } from '@/lib/format';
import { cn } from '@/lib/utils';

/* ── La carte du cycle : point orange sur les jours payés ── */

const PAGE = 31;

/** La carte par pages de 31 cases (un cycle d'un an = 12 pages), ouverte sur la page du jour. */
export function CycleGrid({ cells, className = 'p-4', compact = false }: { cells: CycleCell[]; className?: string; compact?: boolean }) {
  const pages = Math.max(1, Math.ceil(cells.length / PAGE));
  const todayIndex = cells.findIndex((c) => c.state === 'today');
  const lastPaid = cells.reduce((last, c, i) => (c.state === 'paid' ? i : last), -1);
  const focus = todayIndex >= 0 ? todayIndex : Math.max(lastPaid, 0);
  const [page, setPage] = useState(Math.floor(focus / PAGE));
  const shown = cells.slice(page * PAGE, page * PAGE + PAGE);
  const paidCount = cells.filter((c) => c.state === 'paid').length;

  return (
    <div className={cn('tile', className)}>
      {pages > 1 && (
        <div className="mb-3 flex items-center justify-between">
          <button type="button" aria-label="Cases précédentes" disabled={page === 0} onClick={() => setPage(page - 1)} className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground disabled:opacity-30" style={{ background: 'var(--field)' }}>
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="text-center">
            <p className="text-sm font-semibold text-foreground">
              Mises {page * PAGE + 1} à {page * PAGE + shown.length}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {formatDayShort(shown[0].day)} → {formatDayShort(shown[shown.length - 1].day)} · page {page + 1}/{pages}
            </p>
          </div>
          <button type="button" aria-label="Cases suivantes" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground disabled:opacity-30" style={{ background: 'var(--field)' }}>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
      <div className={cn('grid grid-cols-7', compact ? 'gap-y-1' : 'gap-y-1.5')}>
        {shown.map((c) => (
          <div key={c.n} className="flex justify-center">
            <div
              title={`Mise ${c.n} · ${formatDayShort(c.day)}`}
              className={cn(
                'relative flex items-center justify-center rounded-full',
                compact ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm',
                c.n > 99 && (compact ? 'text-[10px]' : 'text-xs'),
                c.state === 'paid' && 'bg-primary/[0.08] font-semibold text-foreground',
                c.state === 'late' && 'font-semibold text-destructive',
                c.state === 'today' && 'font-bold text-primary ring-2 ring-inset ring-primary/60',
                c.state === 'future' && 'text-muted-foreground/60'
              )}
            >
              {c.n}
              {c.state === 'paid' && <span aria-hidden className="absolute bottom-1 h-1 w-1 rounded-full bg-primary" />}
              {c.state === 'late' && <span aria-hidden className="absolute bottom-1 h-1 w-3 rounded-full bg-destructive/50" />}
            </div>
          </div>
        ))}
      </div>
      {pages > 1 && (
        // Vue d'ensemble : une barre par page, remplie selon les cases payées
        <div className="mt-4 flex gap-1" aria-hidden>
          {Array.from({ length: pages }, (_, i) => {
            const slice = cells.slice(i * PAGE, i * PAGE + PAGE);
            const ratio = slice.filter((c) => c.state === 'paid').length / slice.length;
            return (
              <button key={i} type="button" tabIndex={-1} onClick={() => setPage(i)} className={cn('h-1.5 flex-1 overflow-hidden rounded-full', i === page && 'ring-2 ring-primary/40 ring-offset-1 ring-offset-background')} style={{ background: 'var(--field)' }}>
                <span className="block h-full rounded-full bg-primary" style={{ width: `${ratio * 100}%` }} />
              </button>
            );
          })}
        </div>
      )}
      <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground', compact ? 'mt-2' : 'mt-4')}>
        <Legend dot="bg-primary" label="Payée" />
        <Legend dot="bg-destructive/60" label="En retard" />
        <Legend dot="ring-2 ring-primary/60" label="Aujourd’hui" />
        <span className="ml-auto font-medium text-foreground">
          {paidCount}/{cells.length}
        </span>
      </div>
    </div>
  );
}

function Legend({ dot, label }: { dot: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('h-2 w-2 rounded-full', dot)} /> {label}
    </span>
  );
}

