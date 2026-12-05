'use client';

import { useState, type FormEvent } from 'react';
import { Field, Notice, SubmitButton } from '@/components/auth-ui';
import { dayKey } from '@/lib/dates';
import { formatFCFA, plural } from '@/lib/format';
import type { Client } from '@/lib/types';

export interface ClientFormValues {
  full_name: string;
  phone: string;
  daily_amount: string;
  cycle_days: string;
  cycle_start: string;
  already_paid: string;
  note: string;
}

const toInt = (s: string) => Number(s.replace(/[\s.  ]/g, ''));

/** Formulaire client : ajout (avec reprise du carnet papier) ou modification. */
export function ClientForm({
  initial,
  withHistory,
  submitLabel,
  onSubmit,
}: {
  initial?: Client;
  withHistory?: boolean;
  submitLabel: string;
  onSubmit: (v: ClientFormValues) => Promise<string | null>;
}) {
  const [v, setV] = useState<ClientFormValues>({
    full_name: initial?.full_name ?? '',
    phone: initial?.phone ?? '',
    daily_amount: initial ? String(initial.daily_amount) : '',
    cycle_days: String(initial?.cycle_days ?? 31),
    cycle_start: initial?.cycle_start ?? dayKey(),
    already_paid: '',
    note: initial?.note ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof ClientFormValues) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  const daily = toInt(v.daily_amount);
  const already = toInt(v.already_paid);
  const days = toInt(v.cycle_days);
  const coveredDays = daily > 0 && already > 0 ? Math.floor(already / daily) : 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const err = await onSubmit(v);
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Nom du client" autoComplete="off" placeholder="Ex. : Awa Houénou" maxLength={80} required value={v.full_name} onChange={set('full_name')} />
      <Field
        label="Téléphone (facultatif)"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        placeholder="01 97 00 00 00"
        maxLength={20}
        value={v.phone}
        onChange={set('phone')}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Mise par jour (F)"
          inputMode="numeric"
          placeholder="500"
          maxLength={12}
          required
          value={v.daily_amount}
          onChange={set('daily_amount')}
        />
        <Field label="Durée du cycle (jours)" inputMode="numeric" maxLength={3} required value={v.cycle_days} onChange={set('cycle_days')} />
      </div>
      <Field
        label="Début du cycle en cours"
        type="date"
        max={withHistory ? dayKey() : undefined}
        required
        value={v.cycle_start}
        onChange={set('cycle_start')}
        hint={daily > 0 && days > 0 ? `Une carte = ${plural(days, 'mise')} de ${formatFCFA(daily)}, soit ${formatFCFA(daily * days)}.` : undefined}
      />

      {withHistory && (
        <div className="rounded-2xl border border-dashed border-primary/40 bg-primary/[0.05] p-4">
          <Field
            label="Déjà versé dans ce cycle (F)"
            inputMode="numeric"
            placeholder="0"
            maxLength={12}
            value={v.already_paid}
            onChange={set('already_paid')}
            hint={
              coveredDays > 0
                ? `Report du carnet papier : ${plural(coveredDays, 'mise')} cochée${coveredDays > 1 ? 's' : ''} sur sa carte.`
                : 'Ce que le client a déjà versé depuis le début du cycle, d’après votre carnet.'
            }
          />
        </div>
      )}

      <Field label="Note (facultatif)" autoComplete="off" placeholder="Quartier, marché, repère…" maxLength={500} value={v.note} onChange={set('note')} />

      {error && <Notice>{error}</Notice>}
      <SubmitButton busy={busy}>{submitLabel}</SubmitButton>
    </form>
  );
}
