'use client';

import { db, newId, nowIso, type Local } from './local-db';
import { addDays, dayKey } from './dates';
import { clientStatus } from './stats';
import type { Client, Payment, Payout } from './types';
import {
  LIMITS,
  parseAmount,
  parseCycleDays,
  parseDay,
  parseName,
  parseNote,
  parsePhone,
  type Result,
} from './validation';

/**
 * Toutes les écritures de l'app passent ici : validation, puis base locale.
 * La synchro (lib/sync.ts) s'occupe ensuite d'envoyer au serveur.
 */

function fail<T>(r: Result<unknown>): Result<T> {
  return r as Result<T>;
}

export interface ClientInput {
  full_name: string;
  phone?: string;
  daily_amount: string | number;
  cycle_days?: string | number;
  cycle_start?: string;
  note?: string;
}

export async function addClient(collectorId: string, input: ClientInput): Promise<Result<Client>> {
  const name = parseName(input.full_name);
  if (!name.ok) return fail(name);
  const phone = parsePhone(input.phone ?? '');
  if (!phone.ok) return fail(phone);
  const amount = parseAmount(input.daily_amount, LIMITS.dailyAmountMax);
  if (!amount.ok) return fail(amount);
  const cycle = parseCycleDays(input.cycle_days ?? 31);
  if (!cycle.ok) return fail(cycle);
  const start = parseDay(input.cycle_start ?? dayKey());
  if (!start.ok) return fail(start);
  const note = parseNote(input.note ?? '');
  if (!note.ok) return fail(note);

  const now = nowIso();
  const row: Local<Client> = {
    id: newId(),
    collector_id: collectorId,
    full_name: name.value,
    phone: phone.value,
    daily_amount: amount.value,
    cycle_days: cycle.value,
    cycle_start: start.value,
    note: note.value,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    synced: 0,
  };
  await db.clients.add(row);
  return { ok: true, value: row };
}

export async function updateClient(
  collectorId: string,
  id: string,
  input: Partial<ClientInput>
): Promise<Result<Client>> {
  const current = await db.clients.get(id);
  if (!current || current.collector_id !== collectorId) return { ok: false, error: 'Client introuvable.' };

  const changes: Partial<Client> = {};
  if (input.full_name !== undefined) {
    const r = parseName(input.full_name);
    if (!r.ok) return fail(r);
    changes.full_name = r.value;
  }
  if (input.phone !== undefined) {
    const r = parsePhone(input.phone);
    if (!r.ok) return fail(r);
    changes.phone = r.value;
  }
  if (input.daily_amount !== undefined) {
    const r = parseAmount(input.daily_amount, LIMITS.dailyAmountMax);
    if (!r.ok) return fail(r);
    changes.daily_amount = r.value;
  }
  if (input.cycle_days !== undefined) {
    const r = parseCycleDays(input.cycle_days);
    if (!r.ok) return fail(r);
    changes.cycle_days = r.value;
  }
  if (input.cycle_start !== undefined) {
    const r = parseDay(input.cycle_start);
    if (!r.ok) return fail(r);
    changes.cycle_start = r.value;
  }
  if (input.note !== undefined) {
    const r = parseNote(input.note);
    if (!r.ok) return fail(r);
    changes.note = r.value;
  }
  const updated = { ...current, ...changes, updated_at: nowIso(), synced: 0 as const };
  await db.clients.put(updated);
  return { ok: true, value: updated };
}

/** « Marquer payé » : enregistre un versement (par défaut, une mise aujourd'hui). */
export async function recordPayment(
  collectorId: string,
  clientId: string,
  input: { amount?: string | number; paid_on?: string; note?: string } = {}
): Promise<Result<Payment>> {
  const client = await db.clients.get(clientId);
  if (!client || client.collector_id !== collectorId || client.deleted_at) {
    return { ok: false, error: 'Client introuvable.' };
  }
  const amount = parseAmount(input.amount ?? client.daily_amount, LIMITS.paymentMax);
  if (!amount.ok) return fail(amount);
  const day = parseDay(input.paid_on ?? dayKey());
  if (!day.ok) return fail(day);
  if (day.value > dayKey()) return { ok: false, error: 'Impossible d\'enregistrer un versement dans le futur.' };
  const note = parseNote(input.note ?? '');
  if (!note.ok) return fail(note);

  const now = nowIso();
  const row: Local<Payment> = {
    id: newId(),
    collector_id: collectorId,
    client_id: clientId,
    amount: amount.value,
    paid_on: day.value,
    note: note.value,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    synced: 0,
  };
  await db.payments.add(row);
  return { ok: true, value: row };
}

/**
 * Nouveau client repris du carnet papier : crée le client et, s'il avait déjà
 * versé dans le cycle en cours, un versement « Report du carnet papier » daté du
 * début du cycle. Tout ou rien.
 */
export async function addClientWithHistory(
  collectorId: string,
  input: ClientInput & { already_paid?: string | number }
): Promise<Result<Client>> {
  const hasHistory = input.already_paid !== undefined && String(input.already_paid).trim() !== '' && String(input.already_paid).trim() !== '0';
  let already = 0;
  if (hasHistory) {
    const r = parseAmount(input.already_paid!, LIMITS.paymentMax);
    if (!r.ok) return { ok: false, error: `Déjà versé : ${r.error}` };
    already = r.value;
  }
  const start = input.cycle_start ?? dayKey();
  if (already > 0 && start > dayKey()) {
    return { ok: false, error: 'Un cycle qui commence dans le futur ne peut pas avoir de versements.' };
  }

  return db.transaction('rw', db.clients, db.payments, async () => {
    const created = await addClient(collectorId, input);
    if (!created.ok || already === 0) return created;
    const paid = await recordPayment(collectorId, created.value.id, {
      amount: already,
      paid_on: created.value.cycle_start,
      note: 'Report du carnet papier',
    });
    if (!paid.ok) throw new Error(paid.error); // annule aussi la création du client
    return created;
  }).catch((e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : 'Enregistrement impossible.' }));
}

/** Annule un versement (suppression logique : il reste dans l'historique et le journal d'audit). */
export async function cancelPayment(collectorId: string, id: string): Promise<Result<true>> {
  const p = await db.payments.get(id);
  if (!p || p.collector_id !== collectorId) return { ok: false, error: 'Versement introuvable.' };
  if (p.deleted_at) return { ok: true, value: true };
  const now = nowIso();
  await db.payments.update(id, { deleted_at: now, updated_at: now, synced: 0 });
  return { ok: true, value: true };
}

export async function archiveClient(collectorId: string, id: string): Promise<Result<true>> {
  const c = await db.clients.get(id);
  if (!c || c.collector_id !== collectorId) return { ok: false, error: 'Client introuvable.' };
  const now = nowIso();
  await db.clients.update(id, { deleted_at: now, updated_at: now, synced: 0 });
  return { ok: true, value: true };
}

/**
 * Remise de fin de cycle : enregistre ce que le client récupère et la commission,
 * puis démarre son cycle suivant. Tout ou rien (transaction locale).
 */
export async function recordPayout(
  collectorId: string,
  clientId: string,
  input: { paid_on?: string; note?: string } = {}
): Promise<Result<Payout>> {
  const day = parseDay(input.paid_on ?? dayKey());
  if (!day.ok) return fail(day);
  const note = parseNote(input.note ?? '');
  if (!note.ok) return fail(note);

  return db.transaction('rw', db.clients, db.payments, db.payouts, async () => {
    const client = await db.clients.get(clientId);
    if (!client || client.collector_id !== collectorId || client.deleted_at) {
      return { ok: false, error: 'Client introuvable.' } as const;
    }
    const payments = await db.payments.where('client_id').equals(clientId).toArray();
    const s = clientStatus(client, payments, day.value);
    if (s.payoutDue <= 0) return { ok: false, error: 'Rien à remettre pour ce cycle.' } as const;

    const now = nowIso();
    const row: Local<Payout> = {
      id: newId(),
      collector_id: collectorId,
      client_id: clientId,
      amount: s.payoutDue,
      commission: s.commission,
      paid_on: day.value,
      cycle_start: client.cycle_start,
      note: note.value,
      created_at: now,
      updated_at: now,
      deleted_at: null,
      synced: 0,
    };
    await db.payouts.add(row);
    const next = day.value > s.cycleEnd ? addDays(day.value, 1) : addDays(s.cycleEnd, 1);
    await db.clients.update(clientId, { cycle_start: next, updated_at: now, synced: 0 });
    return { ok: true, value: row } as const;
  });
}

/** Nombre de modifications locales pas encore envoyées au serveur. */
export async function countPending(collectorId: string): Promise<number> {
  const [a, b, c] = await Promise.all([
    db.clients.where('[collector_id+synced]').equals([collectorId, 0]).count(),
    db.payments.where('[collector_id+synced]').equals([collectorId, 0]).count(),
    db.payouts.where('[collector_id+synced]').equals([collectorId, 0]).count(),
  ]);
  const profile = await db.profiles.get(collectorId);
  return a + b + c + (profile?.synced === 0 ? 1 : 0);
}

/**
 * Efface toutes les données de CE collecteur sur ce téléphone (déconnexion
 * sur un appareil partagé). Refuse s'il reste des données non envoyées.
 */
export async function wipeLocal(collectorId: string, { force = false } = {}): Promise<Result<true>> {
  if (!force && (await countPending(collectorId)) > 0) {
    return { ok: false, error: 'Des données ne sont pas encore sauvegardées en ligne.' };
  }
  await db.transaction('rw', [db.clients, db.payments, db.payouts, db.profiles, db.meta], async () => {
    await db.clients.where('[collector_id+synced]').between([collectorId, 0], [collectorId, 1], true, true).delete();
    await db.payments.where('[collector_id+synced]').between([collectorId, 0], [collectorId, 1], true, true).delete();
    await db.payouts.where('[collector_id+synced]').between([collectorId, 0], [collectorId, 1], true, true).delete();
    await db.profiles.delete(collectorId);
    await db.meta.where('key').startsWith(`${collectorId}:`).delete();
  });
  return { ok: true, value: true };
}

/** Compléter / modifier son profil (nom, téléphone). */
export async function updateProfile(
  collectorId: string,
  input: { full_name: string; phone: string }
): Promise<Result<true>> {
  const name = parseName(input.full_name);
  if (!name.ok) return fail(name);
  const phone = parsePhone(input.phone);
  if (!phone.ok) return fail(phone);
  const now = nowIso();
  const current = await db.profiles.get(collectorId);
  await db.profiles.put({
    id: collectorId,
    created_at: current?.created_at ?? now,
    full_name: name.value,
    phone: phone.value,
    updated_at: now,
    synced: 0,
  });
  return { ok: true, value: true };
}
