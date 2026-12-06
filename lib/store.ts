'use client';

import { db, newId, nowIso, type Local } from './local-db';
import { addDays, dayKey } from './dates';
import { clientStatus } from './stats';
import { PROFILE_DETAIL_KEYS, type Client, type Payment, type Payout, type ProfileDetails } from './types';
import {
  cleanText,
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
 * Nouveau client repris du carnet papier : crée le client et un versement d'une
 * mise pour chaque jour déjà coché sur sa carte (« Report du carnet papier »).
 * Les jours doivent être dans le cycle en cours, jusqu'à aujourd'hui. Tout ou rien.
 */
export async function addClientWithHistory(
  collectorId: string,
  input: ClientInput & { paid_days?: string[] }
): Promise<Result<Client>> {
  const start = input.cycle_start ?? dayKey();
  const today = dayKey();
  const days = [...new Set(input.paid_days ?? [])].sort();
  for (const d of days) {
    if (!parseDay(d).ok) return { ok: false, error: 'Jour de versement invalide.' };
    if (d < start) return { ok: false, error: 'Un jour coché est avant le début du cycle.' };
    if (d > today) return { ok: false, error: 'Impossible de cocher un jour dans le futur.' };
  }
  const cycle = parseCycleDays(input.cycle_days ?? 31);
  if (cycle.ok && days.length > cycle.value) return { ok: false, error: 'Plus de jours cochés que la durée du cycle.' };

  return db
    .transaction('rw', db.clients, db.payments, async () => {
      const created = await addClient(collectorId, input);
      if (!created.ok || days.length === 0) return created;
      for (const d of days) {
        const paid = await recordPayment(collectorId, created.value.id, {
          amount: created.value.daily_amount,
          paid_on: d,
          note: 'Report du carnet papier',
        });
        if (!paid.ok) throw new Error(paid.error); // annule tout, client compris
      }
      return created;
    })
    .catch((e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : 'Enregistrement impossible.' }));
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
  // Les liens de reçu ne bloquent pas : un lien perdu se recrée d'un geste
  await db.transaction('rw', [db.clients, db.payments, db.payouts, db.receipt_links, db.profiles, db.meta], async () => {
    await db.receipt_links.where('collector_id').equals(collectorId).delete();
    await db.clients.where('[collector_id+synced]').between([collectorId, 0], [collectorId, 1], true, true).delete();
    await db.payments.where('[collector_id+synced]').between([collectorId, 0], [collectorId, 1], true, true).delete();
    await db.payouts.where('[collector_id+synced]').between([collectorId, 0], [collectorId, 1], true, true).delete();
    await db.profiles.delete(collectorId);
    await db.meta.where('key').startsWith(`${collectorId}:`).delete();
  });
  return { ok: true, value: true };
}

/** Champs facultatifs du profil : longueur max (texte) ou numéro de téléphone. */
const DETAIL_RULES: Record<(typeof PROFILE_DETAIL_KEYS)[number], { label: string; max?: number; phone?: true }> = {
  business_name: { label: 'Nom de la tontine', max: 80 },
  whatsapp: { label: 'WhatsApp', phone: true },
  momo_number: { label: 'Mobile Money', phone: true },
  city: { label: 'Ville', max: 60 },
  area: { label: 'Quartier ou zone', max: 80 },
  address: { label: 'Adresse ou repère', max: 160 },
  collection_hours: { label: 'Jours et heures de passage', max: 80 },
  receipt_note: { label: 'Message sur les reçus', max: 200 },
};

/** Compléter / modifier son profil : nom et téléphone, plus les informations facultatives. */
export async function updateProfile(
  collectorId: string,
  input: { full_name: string; phone: string } & Partial<Record<(typeof PROFILE_DETAIL_KEYS)[number], string>>
): Promise<Result<true>> {
  const name = parseName(input.full_name);
  if (!name.ok) return fail(name);
  const phone = parsePhone(input.phone);
  if (!phone.ok) return fail(phone);

  const details: ProfileDetails = {};
  for (const key of PROFILE_DETAIL_KEYS) {
    const raw = input[key];
    if (raw === undefined) continue;
    const rule = DETAIL_RULES[key];
    if (rule.phone) {
      const r = parsePhone(raw);
      if (!r.ok) return { ok: false, error: `${rule.label} : numéro invalide.` };
      details[key] = r.value;
    } else {
      const v = cleanText(raw);
      if (v.length > rule.max!) return { ok: false, error: `${rule.label} : ${rule.max} caractères maximum.` };
      details[key] = v || null;
    }
  }

  const now = nowIso();
  const current = await db.profiles.get(collectorId);
  await db.profiles.put({
    ...(current ?? {}),
    ...details,
    id: collectorId,
    created_at: current?.created_at ?? now,
    full_name: name.value,
    phone: phone.value,
    updated_at: now,
    synced: 0,
  });
  return { ok: true, value: true };
}
