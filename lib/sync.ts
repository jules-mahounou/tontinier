'use client';

import { supabase } from './supabase/client';
import { db, nowIso, setMeta, getMeta, type Local, type SyncedTable, SYNCED_TABLES } from './local-db';
import { PROFILE_DETAIL_KEYS, type Client, type Payment, type Payout, type Profile, type ReceiptLink } from './types';
import { isUuid } from './validation';

/**
 * Synchronisation :
 * - push : envoie tout ce qui est `synced = 0` (après chaque saisie, au retour du
 *   réseau, à l'ouverture, toutes les minutes).
 * - pull : récupère ce qui a changé sur le serveur depuis la dernière fois
 *   (nouveau téléphone, autre appareil). Les modifications locales pas encore
 *   envoyées ne sont jamais écrasées.
 *
 * Conflits : « la modification la plus récente gagne » (updated_at), appliqué
 * côté serveur par un trigger.
 */

const BATCH = 200;
const PAGE = 1000;

type Row = Local<Client> | Local<Payment> | Local<Payout> | Local<ReceiptLink>;

const COLUMNS: Record<SyncedTable, readonly string[]> = {
  clients: ['id', 'collector_id', 'full_name', 'phone', 'daily_amount', 'cycle_days', 'cycle_start', 'note', 'created_at', 'updated_at', 'deleted_at'],
  payments: ['id', 'collector_id', 'client_id', 'amount', 'paid_on', 'note', 'created_at', 'updated_at', 'deleted_at'],
  payouts: ['id', 'collector_id', 'client_id', 'amount', 'commission', 'paid_on', 'cycle_start', 'note', 'created_at', 'updated_at', 'deleted_at'],
  receipt_links: ['id', 'collector_id', 'client_id', 'token', 'created_at', 'updated_at', 'revoked_at', 'deleted_at'],
};

/**
 * Tables ajoutées après coup : tant que la migration n'est pas appliquée sur le
 * serveur, on les saute au lieu de bloquer toute la synchronisation.
 */
const LATER_TABLES = new Set<SyncedTable>(['receipt_links']);
const isMissingTable = (msg: string) => /does not exist|could not find the table|schema cache/i.test(msg);
const NUMERIC = new Set(['daily_amount', 'cycle_days', 'amount', 'commission']);
const TIMESTAMPS = new Set(['created_at', 'updated_at', 'deleted_at', 'revoked_at']);

/** N'envoie que les colonnes connues (jamais `synced` ni un champ ajouté par erreur). */
function pick(table: SyncedTable, row: Record<string, unknown>) {
  return Object.fromEntries(COLUMNS[table].map((c) => [c, row[c] ?? null]));
}

/** Normalise une ligne reçue du serveur (bigint en texte → nombre, dates ISO). */
function fromServer(table: SyncedTable, r: Record<string, unknown>): Row | null {
  if (typeof r.id !== 'string' || !isUuid(r.id)) return null;
  const out: Record<string, unknown> = { synced: 1 };
  for (const c of COLUMNS[table]) {
    const v = r[c];
    if (NUMERIC.has(c)) out[c] = Number(v);
    else if (TIMESTAMPS.has(c)) out[c] = v ? new Date(v as string).toISOString() : null;
    else out[c] = v ?? (c === 'note' ? '' : null);
  }
  return out as unknown as Row;
}

const tableOf = (t: SyncedTable) => db.table<Row, string>(t);

async function pushTable(collectorId: string, table: SyncedTable): Promise<number> {
  let total = 0;
  for (;;) {
    const pending = await tableOf(table).where('[collector_id+synced]').equals([collectorId, 0]).limit(BATCH).toArray();
    if (pending.length === 0) break;
    const { error } = await supabase
      .from(table)
      .upsert(pending.map((r) => pick(table, r as unknown as Record<string, unknown>)), { onConflict: 'id' });
    if (error && LATER_TABLES.has(table) && isMissingTable(error.message)) return total;
    if (error) throw new Error(`Envoi (${table}) : ${error.message}`);

    // Ne marquer « envoyé » que ce qui n'a pas changé pendant l'envoi
    await db.transaction('rw', tableOf(table), async () => {
      for (const sent of pending) {
        const cur = await tableOf(table).get(sent.id);
        if (cur && cur.updated_at === sent.updated_at) await tableOf(table).update(sent.id, { synced: 1 });
      }
    });
    total += pending.length;
    if (pending.length < BATCH) break;
  }
  return total;
}

async function pushProfile(collectorId: string): Promise<number> {
  const local = await db.profiles.get(collectorId);
  if (!local || local.synced === 1) return 0;
  const base = { id: collectorId, full_name: local.full_name, phone: local.phone, updated_at: local.updated_at };
  const details = Object.fromEntries(PROFILE_DETAIL_KEYS.map((k) => [k, local[k] ?? null]));
  // upsert : crée le profil s'il manque (compte créé avant le trigger d'inscription)
  let { error } = await supabase.from('profiles').upsert({ ...base, ...details }, { onConflict: 'id' });
  // Base pas encore migrée (colonnes facultatives absentes) : on envoie au moins le nom et le téléphone
  if (error && /column/i.test(error.message)) ({ error } = await supabase.from('profiles').upsert(base, { onConflict: 'id' }));
  if (error) throw new Error(`Envoi du profil : ${error.message}`);
  const cur = await db.profiles.get(collectorId);
  if (cur && cur.updated_at === local.updated_at) await db.profiles.update(collectorId, { synced: 1 });
  return 1;
}

/**
 * Garantit que le profil du collecteur existe côté serveur avant d'envoyer ses clients
 * (sinon : « violates foreign key constraint clients_collector_id_fkey »). C'est le cas
 * d'un compte créé avant le schéma. INSERT … ON CONFLICT DO NOTHING : ne modifie jamais
 * un profil existant. Fait une fois par session.
 */
const ensuredProfiles = new Set<string>();
async function ensureProfile(collectorId: string) {
  if (ensuredProfiles.has(collectorId)) return;
  const { error } = await supabase.from('profiles').upsert({ id: collectorId }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw new Error(`Profil : ${error.message}`);
  ensuredProfiles.add(collectorId);
}

async function pullTable(collectorId: string, table: SyncedTable): Promise<number> {
  const key = `${collectorId}:pulled:${table}`;
  const since = (await getMeta(key)) ?? '1970-01-01T00:00:00.000Z';
  let latest = since;
  let total = 0;

  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select(COLUMNS[table].join(','))
      .eq('collector_id', collectorId)
      .gte('updated_at', since)
      .order('updated_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error && LATER_TABLES.has(table) && isMissingTable(error.message)) return total;
    if (error) throw new Error(`Récupération (${table}) : ${error.message}`);
    if (!data || data.length === 0) break;

    await db.transaction('rw', tableOf(table), async () => {
      for (const raw of data as unknown as Record<string, unknown>[]) {
        const row = fromServer(table, raw);
        if (!row || row.collector_id !== collectorId) continue; // défense en profondeur
        const local = await tableOf(table).get(row.id);
        if (local && local.synced === 0) continue; // modification locale en attente : prioritaire
        // Déjà à jour (même version) : on n'écrit pas, pour ne pas faire recalculer tout l'écran
        if (local && local.updated_at >= row.updated_at) continue;
        await tableOf(table).put(row);
        total++;
        if (row.updated_at > latest) latest = row.updated_at;
      }
    });
    if (data.length < PAGE) break;
  }
  if (latest !== since) await setMeta(key, latest);
  return total;
}

function sameRecord(a: object, b: object): boolean {
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const k of keys) if ((x[k] ?? null) !== (y[k] ?? null)) return false;
  return true;
}

async function pullProfile(collectorId: string) {
  // select('*') : fonctionne avant comme après l'ajout des champs facultatifs
  const { data, error } = await supabase.from('profiles').select('*').eq('id', collectorId).maybeSingle();
  if (error) throw new Error(`Profil : ${error.message}`);
  if (!data) return;
  const local = await db.profiles.get(collectorId);
  if (local && local.synced === 0) return;
  const next = { ...(data as Profile), synced: 1 as const };
  if (local && sameRecord(local, next)) return; // rien de neuf : pas de réécriture
  await db.profiles.put(next);
}

export const lastSyncKey = (collectorId: string) => `${collectorId}:lastSyncAt`;

let running: Promise<{ pushed: number; pulled: number }> | null = null;

/** Envoie puis récupère. Un seul passage à la fois. */
export function syncAll(collectorId: string): Promise<{ pushed: number; pulled: number }> {
  if (running) return running;
  running = (async () => {
    try {
      await ensureProfile(collectorId);
      let pushed = await pushProfile(collectorId);
      // Ordre important : un versement référence un client
      for (const t of SYNCED_TABLES) pushed += await pushTable(collectorId, t);
      await pullProfile(collectorId);
      let pulled = 0;
      for (const t of SYNCED_TABLES) pulled += await pullTable(collectorId, t);
      await setMeta(lastSyncKey(collectorId), nowIso());
      return { pushed, pulled };
    } finally {
      running = null;
    }
  })();
  return running;
}
