'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { Field, Notice, SubmitButton } from '@/components/auth-ui';
import { DayPicker } from '@/components/day-picker';
import { DialogFooter } from '@/components/ui/dialog';
import { addDays, dayKey, isDayKey } from '@/lib/dates';
import { formatFCFA, plural } from '@/lib/format';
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
  const set = (k: Exclude<keyof ClientFormValues, 'paid_days'>) => (e: { target: { value: string } }) =>
    setV((s) => ({ ...s, [k]: e.target.value }));

  const daily = toInt(v.daily_amount);
  const days = toInt(v.cycle_days);
  const today = dayKey();
  const validStart = isDayKey(v.cycle_start);
  const cycleEnd = validStart && days > 0 ? addDays(v.cycle_start, days - 1) : v.cycle_start;
  const pickerMax = cycleEnd < today ? cycleEnd : today;
  const canPick = withHistory && validStart && days > 0 && v.cycle_start <= today;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const inCycle = v.paid_days.filter((d) => d >= v.cycle_start && d <= pickerMax);
    const err = await onSubmit({ ...v, paid_days: canPick ? inCycle : [] });
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="stack">
        <Field label="Nom du client" autoComplete="off" placeholder="Ex. : Awa Houénou" maxLength={80} required value={v.full_name} onChange={set('full_name')} />
        <Field label="Téléphone (facultatif)" type="tel" inputMode="tel" autoComplete="off" placeholder="01 97 00 00 00" maxLength={20} value={v.phone} onChange={set('phone')} />
      </div>

      <div>
        <div className="stack">
          <div className="row">
            <Field label="Mise par jour (F)" inputMode="numeric" placeholder="500" maxLength={12} required value={v.daily_amount} onChange={set('daily_amount')} />
            <Field label="Cycle (jours)" inputMode="numeric" maxLength={3} required value={v.cycle_days} onChange={set('cycle_days')} />
          </div>
          <Field label="Début du cycle en cours" type="date" required value={v.cycle_start} onChange={set('cycle_start')} />
        </div>
        {daily > 0 && days > 0 && (
          <p className="mt-1.5 px-1 text-xs text-muted-foreground">
            Une carte = {plural(days, 'mise')} de {formatFCFA(daily)}, soit {formatFCFA(daily * days)}.
          </p>
        )}
      </div>

      {withHistory && (
        <section>
          <h3 className="text-sm font-bold text-foreground">Déjà payé dans ce cycle</h3>
          <p className="mb-3 mt-0.5 text-xs text-muted-foreground">Cochez les jours déjà notés dans votre carnet papier.</p>
          {canPick ? (
            <DayPicker
              key={`${v.cycle_start}:${days}`}
              min={v.cycle_start}
              max={pickerMax}
              value={v.paid_days.filter((d) => d >= v.cycle_start && d <= pickerMax)}
              onChange={(paid_days) => setV((s) => ({ ...s, paid_days }))}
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
