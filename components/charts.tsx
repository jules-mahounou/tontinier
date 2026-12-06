'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { formatDayShort, formatFCFA, formatFCFACompact, plural } from '@/lib/format';
import type { ClientStatus } from '@/lib/stats';
import { cn } from '@/lib/utils';

/*
 * Graphiques du tableau de bord : SVG faits main, sans bibliothèque.
 * Palette : orange du logo, blanc, noir ; tout le reste en transparence.
 */

const ORANGE = '#F15A24';

/* ── Outils ── */

type Pt = [number, number];

/** Courbe lissée (Catmull-Rom → Bézier) passant par tous les points. */
function smooth(points: Pt[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M${points[0][0]},${points[0][1]}`;
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

/** Place une série dans un cadre (x de gauche à droite, y inversé). */
function project(values: number[], w: number, h: number, pad = { t: 8, b: 8, l: 0, r: 0 }, fromZero = true): Pt[] {
  const max = Math.max(...values, fromZero ? 1 : -Infinity);
  // fromZero = false : l'échelle suit les données (variations visibles même autour d'une valeur haute)
  const min = fromZero ? Math.min(...values, 0) : Math.min(...values) - (max - Math.min(...values)) * 0.15;
  const span = max - min || 1;
  const n = Math.max(values.length - 1, 1);
  return values.map((v, i) => [
    pad.l + (i / n) * (w - pad.l - pad.r),
    pad.t + (1 - (v - min) / span) * (h - pad.t - pad.b),
  ]);
}

function Delta({ value, className }: { value: number | null; className?: string }) {
  if (value === null) return null;
  const up = value >= 0;
  return (
    <span className={cn('font-bold', className)}>
      {up ? '+' : ''}
      {value.toLocaleString('fr-FR')} %
    </span>
  );
}

/** Carte de graphique sur aplat. */
export function ChartCard({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('tile p-5', className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-foreground">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Onglets compacts (7 j · 30 j · 90 j…), collés. */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="row shrink-0 [--r:999px]" role="tablist">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn('rc h-7 whitespace-nowrap px-2.5 text-[11px] font-semibold transition-colors', value === o.id ? 'bg-foreground text-background' : 'text-muted-foreground')}
          style={value === o.id ? undefined : { background: 'var(--field)' }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ── 1. Carte « marché » : dégradé orange → noir, grosse valeur, courbe épaisse et repère ── */

export function MarketCard({
  title,
  value,
  delta,
  deltaLabel,
  series,
  footnote,
}: {
  title: string;
  value: string;
  delta: number | null;
  deltaLabel: string;
  series: number[];
  footnote?: string;
}) {
  // Courbe dans son propre cadre : sous le texte sur téléphone, à droite à partir de la tablette
  const W = 300;
  const H = 120;
  const pts = project(series.length > 1 ? series : [0, ...series], W, H, { t: 26, b: 10, l: 4, r: 30 }, false);
  const last = pts[pts.length - 1];
  const up = (delta ?? 0) >= 0;
  const path = smooth(pts);

  return (
    <section
      className="rc relative isolate overflow-hidden p-5 text-white sm:min-h-[210px]"
      style={{ background: `linear-gradient(115deg, ${ORANGE} 0%, #c8431a 32%, #1a0c07 68%, #0a0a0a 100%)` }}
    >
      <div className="relative z-10 sm:max-w-[42%]">
        <p className="text-sm font-medium text-white/80">{title}</p>
        <p className="mt-2 text-[2.4rem] font-black leading-none tracking-tight sm:text-[2.6rem]">{value}</p>
        <p className="mt-3 text-xs leading-relaxed text-white/75">
          {delta === null ? (
            footnote
          ) : (
            <>
              <Delta value={delta} className="text-white" /> {deltaLabel}
            </>
          )}
        </p>
      </div>
      <div className="relative -mx-5 -mb-5 mt-3 h-32 sm:absolute sm:inset-y-0 sm:right-0 sm:mx-0 sm:mb-0 sm:mt-0 sm:h-auto sm:w-[58%]">
        <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
          <path d={path} fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth="9" strokeLinecap="round" />
          <path d={path} pathLength={1} className="chart-draw" fill="none" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <line x1={last[0]} y1={last[1]} x2={last[0]} y2={H} stroke="rgb(255 255 255 / 0.35)" strokeDasharray="3 4" className="chart-fade" />
        </svg>
        {/* Repère + badge en HTML : cercles ronds quel que soit le format */}
        <div className="chart-pop absolute" style={{ left: `${(last[0] / W) * 100}%`, top: `${(last[1] / H) * 100}%` }}>
          <span className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full p-1.5" style={{ background: 'rgb(241 90 36 / 0.25)' }}>
            <span className="block h-3.5 w-3.5 rounded-full border-[3px] border-[#F15A24] bg-white" />
          </span>
          {delta !== null && (
            <span
              className={cn(
                'absolute bottom-4 right-0 translate-x-3 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-bold',
                up ? 'bg-white text-[#F15A24]' : 'bg-black/70 text-white'
              )}
            >
              {up ? '+' : ''}
              {delta.toLocaleString('fr-FR')} %
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

/* ── 2. Carte lumineuse : fond noir, lueur en bas, courbe avec point au sommet ── */

export function GlowCard({
  label,
  value,
  caption,
  tag,
  series,
  tone = 'orange',
}: {
  label: string;
  value: string;
  caption: string;
  tag: string;
  series: number[];
  tone?: 'orange' | 'white';
}) {
  const id = useId().replace(/:/g, '');
  const W = 200;
  const H = 90;
  const values = series.length > 1 ? series : [0, ...series];
  const pts = project(values, W, H, { t: 14, b: 6, l: 6, r: 6 }, false);
  const peakIndex = values.indexOf(Math.max(...values));
  const peak = pts[peakIndex];
  const color = tone === 'orange' ? ORANGE : '#ffffff';

  return (
    <section className="rc relative isolate flex min-h-[240px] flex-col overflow-hidden bg-[#0a0a0a] p-4 text-white ring-1 ring-inset ring-white/[0.06]">
      {/* Lueur du bas */}
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 -z-10 h-2/3"
        style={{ background: `radial-gradient(120% 70% at 50% 100%, ${tone === 'orange' ? 'rgb(241 90 36 / 0.55)' : 'rgb(255 255 255 / 0.22)'} 0%, transparent 70%)` }}
      />
      <div aria-hidden className="absolute inset-x-6 bottom-0 -z-10 h-px" style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} />
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] text-white/50">{label}</span>
        <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/70">{tag}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full overflow-visible" aria-hidden>
        <defs>
          <filter id={`g${id}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>
        <path d={smooth(pts)} fill="none" stroke={color} strokeOpacity="0.35" strokeWidth="4" filter={`url(#g${id})`} />
        <path d={smooth(pts)} pathLength={1} className="chart-draw" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        <g className="chart-pop">
          <circle cx={peak[0]} cy={peak[1]} r="9" fill={color} opacity="0.25" filter={`url(#g${id})`} />
          <circle cx={peak[0]} cy={peak[1]} r="4" fill={color} />
        </g>
      </svg>
      <div className="mt-auto pt-2 text-center">
        <p className="text-[11px] text-white/60">{label}</p>
        <p className="text-3xl font-black tracking-tight">{value}</p>
        <p className="mt-0.5 text-[10px] text-white/45">{caption}</p>
      </div>
    </section>
  );
}

/* ── 3. Barres de la semaine : encaissé plein, prévu hachuré, aujourd'hui en avant ── */

export function WeekBarsChart({
  bars,
}: {
  bars: { day: string; collected: number; expected: number; future: boolean; today: boolean }[];
}) {
  const id = useId().replace(/:/g, '');
  const H = 140;
  const max = Math.max(...bars.map((b) => Math.max(b.collected, b.expected)), 1);
  const letters = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];
  const total = bars.reduce((s, b) => s + b.collected, 0);
  const forecast = bars.filter((b) => b.future).reduce((s, b) => s + b.expected, 0);

  return (
    <ChartCard
      title="Cette semaine"
      subtitle={
        <>
          {formatFCFA(total)} encaissés{forecast > 0 && <> · {formatFCFA(forecast)} prévus d’ici dimanche</>}
        </>
      }
    >
      <svg width="0" height="0" className="absolute" aria-hidden>
        <defs>
          <pattern id={`h${id}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="currentColor" fillOpacity="0.06" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" strokeOpacity="0.35" strokeWidth="2" />
          </pattern>
        </defs>
      </svg>
      <div className="grid grid-cols-7 items-end gap-1.5 sm:gap-2.5" style={{ height: H + 28 }}>
        {bars.map((b, i) => {
          const v = b.future ? b.expected : b.collected;
          const h = Math.max(4, Math.round((v / max) * H));
          return (
            <div key={b.day} className="flex h-full flex-col items-center justify-end gap-1.5">
              {b.today && (
                <span className="chart-fade whitespace-nowrap rounded-md bg-foreground px-1.5 py-0.5 text-[10px] font-bold text-background">
                  {formatFCFACompact(b.collected)}
                </span>
              )}
              <svg width="100%" height={h} className="chart-grow block text-foreground" style={{ animationDelay: `${i * 60}ms` }} aria-hidden>
                <rect
                  width="100%"
                  height={h}
                  rx="8"
                  fill={b.future ? `url(#h${id})` : b.today ? ORANGE : 'currentColor'}
                  fillOpacity={b.future || b.today ? 1 : 0.16}
                />
              </svg>
              <span className={cn('text-[11px]', b.today ? 'font-bold text-primary' : 'text-muted-foreground')}>{letters[i]}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex gap-4 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-foreground/20" /> Encaissé
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-primary" /> Aujourd’hui
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="10" height="10" className="text-foreground" aria-hidden>
            <rect width="10" height="10" rx="2" fill={`url(#h${id})`} />
          </svg>{' '}
          Prévu
        </span>
      </div>
    </ChartCard>
  );
}

/* ── 4. Matrice de points : encaissé jour par jour ── */

type Range = '7' | '30' | '90';

export function DotMatrixCard({
  windows,
}: {
  windows: Record<Range, { points: { day: string; amount: number }[]; total: number; delta: number | null }>;
}) {
  const [range, setRange] = useState<Range>('30');
  const w = windows[range];
  // 90 jours : regroupés par semaine pour rester lisibles
  const columns = useMemo(() => {
    if (range !== '90') return w.points.map((p) => ({ label: p.day, amount: p.amount }));
    const out: { label: string; amount: number }[] = [];
    for (let i = 0; i < w.points.length; i += 7) {
      const chunk = w.points.slice(i, i + 7);
      out.push({ label: chunk[0].day, amount: chunk.reduce((s, p) => s + p.amount, 0) });
    }
    return out;
  }, [w, range]);
  const ROWS = 12;
  const max = Math.max(...columns.map((c) => c.amount), 1);
  const first = w.points[0]?.day;
  const last = w.points[w.points.length - 1]?.day;

  return (
    <section className="tile p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">Encaissé · {range} jours</p>
          <p className="mt-1 text-3xl font-black tracking-tight text-foreground">
            {w.delta === null ? formatFCFA(w.total) : (
              <>
                {w.delta >= 0 ? '+' : ''}
                {w.delta.toLocaleString('fr-FR')}
                <span className="text-lg">%</span>
              </>
            )}
          </p>
          {w.delta !== null && <p className="text-xs text-muted-foreground">{formatFCFA(w.total)} sur la période</p>}
        </div>
        <Segmented<Range>
          value={range}
          onChange={setRange}
          options={[
            { id: '7', label: '7 J' },
            { id: '30', label: '30 J' },
            { id: '90', label: '90 J' },
          ]}
        />
      </div>
      <div className="mt-5 flex h-[108px] items-end gap-[3px]" role="img" aria-label={`Encaissé jour par jour sur ${range} jours`}>
        {columns.map((c, i) => {
          const filled = c.amount > 0 ? Math.max(1, Math.round((c.amount / max) * ROWS)) : 0;
          return (
            <div key={c.label} className="chart-fade flex flex-1 flex-col-reverse gap-[3px]" style={{ animationDelay: `${i * 12}ms` }} title={`${formatDayShort(c.label)} : ${formatFCFA(c.amount)}`}>
              {Array.from({ length: ROWS }, (_, r) => (
                <span
                  key={r}
                  className={cn(
                    'mx-auto aspect-square w-full max-w-[6px] rounded-full',
                    r < filled ? (i === columns.length - 1 ? 'bg-primary' : 'bg-foreground/80') : 'bg-foreground/[0.07]'
                  )}
                />
              ))}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
        <span>{first && formatDayShort(first)}</span>
        <span className="text-foreground">{last && formatDayShort(last)}</span>
      </div>
    </section>
  );
}

/* ── 5. Haltères : attendu ○ — versé ● par client ── */

export function DumbbellCard({
  rows,
  more = 0,
}: {
  rows: { id: string; label: string; expected: number; paid: number; gap: number }[];
  more?: number;
}) {
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(...rows.flatMap((r) => [r.expected, r.paid]), 1);
  const ticks = [0.25, 0.5, 0.75];
  const pct = (v: number) => `${(v / max) * 100}%`;

  return (
    <ChartCard
      title="Attendu et versé"
      subtitle="Depuis le début du cycle de chaque client"
      action={
        <div className="flex shrink-0 items-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-[1.5px] border-foreground/60" /> Attendu
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-primary" /> Versé
          </span>
        </div>
      }
    >
      <div className="relative">
        {/* Repères verticaux */}
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-[7.5rem] right-16">
          {ticks.map((t) => (
            <span key={t} className="absolute inset-y-0 w-px bg-foreground/[0.06]" style={{ left: `${t * 100}%` }} />
          ))}
        </div>
        <ul className="relative space-y-0.5">
          {rows.map((r, i) => {
            const lo = Math.min(r.expected, r.paid);
            const hi = Math.max(r.expected, r.paid);
            const on = active === r.id;
            return (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setActive(on ? null : r.id)}
                  className={cn('relative flex h-9 w-full items-center gap-3 rounded-lg px-1 text-left transition-colors', on && 'bg-foreground/[0.05]')}
                >
                  <span className={cn('w-[6.75rem] shrink-0 truncate text-xs', on ? 'font-bold text-foreground' : 'text-muted-foreground')}>{r.label}</span>
                  <span className="relative h-full flex-1">
                    <span
                      className="chart-grow-x absolute top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-foreground/30"
                      style={{ left: pct(lo), width: `calc(${pct(hi)} - ${pct(lo)})`, animationDelay: `${i * 50}ms` }}
                    />
                    <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-foreground/60 bg-background" style={{ left: pct(r.expected) }} />
                    <span className="chart-pop absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary" style={{ left: pct(r.paid), animationDelay: `${600 + i * 50}ms` }} />
                    {on && (
                      <span className="absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg bg-foreground px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-background shadow-lg">
                        <span className="text-primary">●</span> versé {formatFCFA(r.paid)}
                        <br />○ attendu {formatFCFA(r.expected)}
                      </span>
                    )}
                  </span>
                  <span className={cn('w-14 shrink-0 text-right text-xs font-bold', r.gap < 0 ? 'text-destructive' : r.gap > 0 ? 'text-primary' : 'text-muted-foreground')}>
                    {r.gap > 0 ? '+' : r.gap < 0 ? '−' : ''}
                    {formatFCFACompact(Math.abs(r.gap))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <Link href="/carnet/clients" className="mt-3 block text-center text-sm font-semibold text-primary">
        {more > 0 ? `Voir les ${plural(more, 'autre')} clients` : 'Voir tous les clients'}
      </Link>
    </ChartCard>
  );
}

/* ── 6. Barres horizontales : retards en francs ── */

export function LateBarsCard({ rows, more = 0 }: { rows: { id: string; label: string; amount: number; days: number }[]; more?: number }) {
  const max = Math.max(...rows.map((r) => r.amount), 1);
  const total = rows.reduce((s, r) => s + r.amount, 0);
  return (
    <ChartCard title="Retards" subtitle={rows.length ? `${formatFCFA(total)} attendus de ${plural(rows.length, 'client')}` : 'Personne n’est en retard'}>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Tous vos clients sont à jour.</p>
      ) : (
        <ul className="stack">
          {rows.map((r, i) => (
            <li key={r.id}>
              <Link href={`/carnet/client?id=${r.id}`} className="rc relative flex h-11 items-center overflow-hidden px-3" style={{ background: 'var(--field)' }}>
                <span
                  aria-hidden
                  className="chart-grow-x absolute inset-y-0 left-0"
                  style={{ width: `${Math.max(6, (r.amount / max) * 100)}%`, background: 'linear-gradient(90deg, rgb(241 90 36 / 0.10), rgb(241 90 36 / 0.32))', animationDelay: `${i * 60}ms` }}
                />
                <span className="relative min-w-0 flex-1 truncate text-sm font-medium text-foreground">{r.label}</span>
                <span className="relative ml-3 shrink-0 text-xs text-muted-foreground">{plural(r.days, 'mise')}</span>
                <span className="relative ml-3 w-20 shrink-0 text-right text-sm font-bold text-foreground">{formatFCFA(r.amount)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {more > 0 && (
        <Link href="/carnet/clients?filtre=retard" className="mt-3 block text-center text-sm font-semibold text-primary">
          Voir les {plural(more, 'autre')} en retard
        </Link>
      )}
    </ChartCard>
  );
}

/* ── 7. Cartes « prochains récipiendaires » ── */

export function RecipientCard({ s }: { s: ClientStatus }) {
  const pct = Math.min(100, Math.round((s.paidDays / s.client.cycle_days) * 100));
  const when = s.daysToEnd < 0 ? 'Cycle terminé' : s.daysToEnd === 0 ? 'Aujourd’hui' : s.daysToEnd === 1 ? 'Demain' : `Dans ${s.daysToEnd} jours`;
  return (
    <Link
      href={`/carnet/client?id=${s.client.id}`}
      className="rc relative isolate flex min-h-[170px] w-[15.5rem] shrink-0 snap-start flex-col overflow-hidden bg-[#0a0a0a] p-4 text-white ring-1 ring-inset ring-white/[0.06] sm:w-auto"
    >
      <div
        aria-hidden
        className="absolute -right-10 -top-12 -z-10 h-40 w-40 rounded-full"
        style={{ background: `radial-gradient(circle, rgb(241 90 36 / ${s.daysToEnd <= 0 ? 0.6 : 0.4}) 0%, transparent 70%)` }}
      />
      <p className="text-[11px] text-white/50">Fin le {formatDayShort(s.cycleEnd)}</p>
      <p className="mt-1 truncate text-base font-bold">{s.client.full_name}</p>
      <p className="text-[11px] text-white/50">Mise {formatFCFA(s.client.daily_amount)}</p>
      <div className="mt-auto pt-4">
        <div className="mb-1 flex justify-between text-[11px]">
          <span className="text-white/60">Progression</span>
          <span className="font-semibold">{pct} %</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
          <div className="chart-grow-x h-full rounded-full" style={{ width: `${pct}%`, background: `linear-gradient(90deg, rgb(241 90 36 / 0.6), ${ORANGE})` }} />
        </div>
        <div className="mt-3 flex items-end justify-between gap-2">
          <div>
            <p className="text-[10px] text-white/50">À remettre</p>
            <p className="text-lg font-black leading-tight">{formatFCFA(s.payoutDue)}</p>
          </div>
          <span className={cn('shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold', s.daysToEnd <= 0 ? 'bg-primary text-white' : 'bg-white/10 text-white/80')}>
            {when}
          </span>
        </div>
      </div>
    </Link>
  );
}

/* ── Bilan des fonds : reçu → remis → détenu ── */

export function FundsCard({ collected, paidOut, commissions, held }: { collected: number; paidOut: number; commissions: number; held: number }) {
  const total = Math.max(collected, 1);
  return (
    <ChartCard title="Bilan des fonds" subtitle="Depuis le début">
      <div className="flex h-3 overflow-hidden rounded-full" style={{ background: 'var(--field)' }} aria-hidden>
        <span className="chart-grow-x h-full bg-foreground/80" style={{ width: `${(paidOut / total) * 100}%` }} />
        <span className="chart-grow-x h-full bg-primary" style={{ width: `${(held / total) * 100}%`, animationDelay: '200ms' }} />
      </div>
      <dl className="stack mt-4">
        <div className="tile flex items-center justify-between px-4 py-3" style={{ background: 'var(--field)' }}>
          <dt className="text-sm text-muted-foreground">Total reçu</dt>
          <dd className="font-bold text-foreground">{formatFCFA(collected)}</dd>
        </div>
        <div className="tile flex items-center justify-between px-4 py-3" style={{ background: 'var(--field)' }}>
          <dt className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-foreground/80" /> Remis aux clients
          </dt>
          <dd className="font-bold text-foreground">− {formatFCFA(paidOut)}</dd>
        </div>
        <div className="tile flex items-center justify-between px-4 py-3" style={{ background: 'var(--field)' }}>
          <dt className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
            <span className="h-2 w-2 rounded-full bg-primary" /> Détenu pour vos clients
          </dt>
          <dd className="text-lg font-black text-primary">{formatFCFA(held)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">
        Dont commissions gagnées sur les remises : <b className="text-foreground">{formatFCFA(commissions)}</b>
      </p>
    </ChartCard>
  );
}
