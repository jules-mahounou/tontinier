'use client';

import { useCallback, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Field, Notice, SubmitButton } from '@/components/auth-ui';
import { DayPicker } from '@/components/day-picker';
import { DialogFooter } from '@/components/ui/dialog';
import { addDays, dayKey, isDayKey } from '@/lib/dates';
import { formatDayShort, formatFCFA, plural } from '@/lib/format';
import { DURATION_PRESETS, MAX_CYCLE_DAYS, dailyFromTarget, presetDays, presetOf, type DurationPreset } from '@/lib/cycle';
import { cn } from '@/lib/utils';
import type { Client } from '@/lib/types';

export interface ClientFormValues {
  full_name: string;
  phone: string;
  daily_amount: string;
  cycle_days: string;
  cycle_start: string;
  paid_days: string[];
  note: string;
}

const toInt = (s: string) => Number(s.replace(/[\s.  ]/g, ''));

/**
 * Formulaire client : ajout (avec reprise du carnet papier, jour par jour) ou modification.
 * Champs groupés : les bords qui se touchent restent droits.
 */
export function ClientForm({
  initial,
  initialName,
  withHistory,
  submitLabel,
  onSubmit,
  extra,
}: {
  initial?: Client;
  initialName?: string;
  withHistory?: boolean;
  submitLabel: string;
  onSubmit: (v: ClientFormValues) => Promise<string | null>;
  extra?: ReactNode;
}) {
  const [v, setV] = useState<ClientFormValues>({
    full_name: initial?.full_name ?? initialName ?? '',
    phone: initial?.phone ?? '',
    daily_amount: initial ? String(initial.daily_amount) : '',
    cycle_days: String(initial?.cycle_days ?? 31),
    cycle_start: initial?.cycle_start ?? dayKey(),
    paid_days: [],
    note: initial?.note ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Le tontinier choisit une durée (« 3 mois ») ou un objectif ; l'app calcule le reste
  const [preset, setPreset] = useState<DurationPreset>(() => (initial ? presetOf(initial.cycle_days, initial.cycle_start) : 'd31'));
  const [amountMode, setAmountMode] = useState<'mise' | 'objectif'>('mise');
  const [target, setTarget] = useState('');
  const set = (k: Exclude<keyof ClientFormValues, 'paid_days'>) => (e: { target: { value: string } }) =>
    setV((s) => ({ ...s, [k]: e.target.value }));

  const today = dayKey();
  const validStart = isDayKey(v.cycle_start);
  const days = preset === 'custom' ? toInt(v.cycle_days) : validStart ? presetDays(preset, v.cycle_start) : 0;
  const fromTarget = amountMode === 'objectif' ? dailyFromTarget(toInt(target), days) : null;
  const daily = amountMode === 'objectif' ? (fromTarget?.daily ?? 0) : toInt(v.daily_amount);
  const cycleEnd = validStart && days > 0 ? addDays(v.cycle_start, days - 1) : v.cycle_start;
  const pickerMax = cycleEnd < today ? cycleEnd : today;
  const canPick = withHistory && validStart && days > 0 && v.cycle_start <= today;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const inCycle = v.paid_days.filter((d) => d >= v.cycle_start && d <= pickerMax);
    if (amountMode === 'objectif' && !fromTarget) {
      setBusy(false);
      setError('Indiquez l’objectif total et la durée du cycle.');
      return;
    }
    const err = await onSubmit({
      ...v,
      daily_amount: amountMode === 'objectif' ? String(daily) : v.daily_amount,
      cycle_days: String(days || v.cycle_days),
      paid_days: canPick ? inCycle : [],
    });
    setBusy(false);
    if (err) setError(err);
  };

  // Le calendrier ne se redessine pas à chaque lettre tapée dans les autres champs
  const pickedDays = useMemo(
    () => v.paid_days.filter((d) => d >= v.cycle_start && d <= pickerMax),
    [v.paid_days, v.cycle_start, pickerMax]
  );
  const setPaidDays = useCallback((paid_days: string[]) => setV((s) => ({ ...s, paid_days })), []);

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="stack">
        <Field label="Nom du client" autoComplete="off" placeholder="Ex. : Awa Houénou" maxLength={80} required value={v.full_name} onChange={set('full_name')} />
        <Field label="Téléphone (facultatif)" type="tel" inputMode="tel" autoComplete="off" placeholder="01 97 00 00 00" maxLength={20} value={v.phone} onChange={set('phone')} />
      </div>

      <section className="space-y-3">
        <h3 className="text-sm font-bold text-foreground">Cotisation</h3>

        {/* Ce que le tontinier connaît : la mise par jour, ou l'objectif du client */}
        <div className="row" role="radiogroup" aria-label="Montant connu">
          {(
            [
              ['mise', 'Mise par jour'],
              ['objectif', 'Objectif total'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={amountMode === id}
              onClick={() => setAmountMode(id)}
              className={cn('rc h-10 text-sm font-semibold transition-colors', amountMode === id ? 'bg-foreground text-background' : 'text-muted-foreground')}
              style={amountMode === id ? undefined : { background: 'var(--field)' }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="row">
          {amountMode === 'mise' ? (
            <Field label="Mise par jour (F)" inputMode="numeric" placeholder="500" maxLength={12} required value={v.daily_amount} onChange={set('daily_amount')} />
          ) : (
            <Field label="Objectif total (F)" inputMode="numeric" placeholder="100 000" maxLength={13} required value={target} onChange={(e) => setTarget(e.target.value)} />
          )}
          <Field label="Début du cycle" type="date" required value={v.cycle_start} onChange={set('cycle_start')} />
        </div>

        {/* Durée : en mois réels, calculée à partir du début */}
        <div>
          <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">Durée du cycle</p>
          <div className="-mx-1 flex flex-wrap gap-1.5 px-1">
            {DURATION_PRESETS.map((d) => (
              <button
                key={d.id}
                type="button"
                aria-pressed={preset === d.id}
                onClick={() => {
                  setPreset(d.id);
                  if (d.id === 'custom' && validStart && preset !== 'custom') setV((x) => ({ ...x, cycle_days: String(days || 31) }));
                }}
                className={cn(
                  'h-9 rounded-full px-3.5 text-sm font-medium transition-colors',
                  preset === d.id ? 'bg-foreground text-background' : 'text-foreground'
                )}
                style={preset === d.id ? undefined : { background: 'var(--field)' }}
              >
                {d.label}
              </button>
            ))}
          </div>
          {preset === 'custom' && (
            <Field
              className="mt-2"
              label={`Nombre de jours (1 à ${MAX_CYCLE_DAYS})`}
              inputMode="numeric"
              maxLength={3}
              required
              value={v.cycle_days}
              onChange={set('cycle_days')}
            />
          )}
        </div>

        {/* Le calcul, fait pour lui */}
        {days > 0 && validStart && (
          <div className="tile space-y-1 px-4 py-3 text-sm">
            <p className="text-foreground">
              <b>{plural(days, 'jour')}</b>
              <span className="text-muted-foreground">
                {' '}
                · du {formatDayShort(v.cycle_start)} au {formatDayShort(cycleEnd)}
              </span>
            </p>
            {daily > 0 && (
              <p className="text-muted-foreground">
                {amountMode === 'objectif' ? (
                  <>
                    Mise : <b className="text-foreground">{formatFCFA(daily)} par jour</b>
                    {fromTarget && fromTarget.reached !== toInt(target) && <> (arrondie : total {formatFCFA(fromTarget.reached)})</>}
                  </>
                ) : (
                  <>
                    Total du cycle : <b className="text-foreground">{formatFCFA(daily * days)}</b>
                  </>
                )}
                {' · '}remise : {formatFCFA(daily * days - daily)} (commission {formatFCFA(daily)})
              </p>
            )}
          </div>
        )}
      </section>

      {withHistory && (
        <section>
          <h3 className="text-sm font-bold text-foreground">Déjà payé dans ce cycle</h3>
          <p className="mb-3 mt-0.5 text-xs text-muted-foreground">Cochez les jours déjà notés dans votre carnet papier.</p>
          {canPick ? (
            <DayPicker
              key={`${v.cycle_start}:${days}`}
              min={v.cycle_start}
              max={pickerMax}
              value={pickedDays}
              onChange={setPaidDays}
              dailyAmount={daily > 0 ? daily : 0}
              maxCount={days}
            />
          ) : (
            <p className="tile px-4 py-3 text-sm text-muted-foreground">
              {v.cycle_start > today ? 'Le cycle commence plus tard : rien à reporter.' : 'Indiquez la mise, le cycle et sa date de début.'}
            </p>
          )}
        </section>
      )}

      <Field label="Note (facultatif)" autoComplete="off" placeholder="Quartier, marché, repère…" maxLength={500} value={v.note} onChange={set('note')} />

      {error && <Notice>{error}</Notice>}
      {extra}
      <DialogFooter>
        <SubmitButton busy={busy}>{submitLabel}</SubmitButton>
      </DialogFooter>
    </form>
  );
}
