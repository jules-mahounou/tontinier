'use client';

import Dexie, { type EntityTable } from 'dexie';
import type { Client, Payment, Payout, Profile, ReceiptLink } from './types';

/**
 * Base locale (IndexedDB) — ce que l'app lit et écrit en premier.
 * `lib/sync.ts` envoie les lignes `synced = 0` à Supabase dès qu'il y a du réseau,
 * et récupère les changements faits ailleurs.
 */

/** 0 = modification locale pas encore envoyée, 1 = à jour avec le serveur */
export type SyncFlag = 0 | 1;

export type Local<T> = T & { synced: SyncFlag };

export interface SyncMeta {
  key: string;
  value: string;
}

class TontinierDB extends Dexie {
  profiles!: EntityTable<Local<Profile>, 'id'>;
  clients!: EntityTable<Local<Client>, 'id'>;
  payments!: EntityTable<Local<Payment>, 'id'>;
  payouts!: EntityTable<Local<Payout>, 'id'>;
  receipt_links!: EntityTable<Local<ReceiptLink>, 'id'>;
  meta!: EntityTable<SyncMeta, 'key'>;

  constructor() {
    super('tontinier');
    this.version(1).stores({
      profiles: 'id, synced',
      clients: 'id, [collector_id+synced], [collector_id+full_name]',
      payments: 'id, [collector_id+synced], [collector_id+paid_on], client_id',
      payouts: 'id, [collector_id+synced], client_id',
      meta: 'key',
    });
    // Lecture de tout le carnet d'un collecteur sans passer par l'état de synchro
    this.version(2).stores({
      clients: 'id, collector_id, [collector_id+synced], [collector_id+full_name]',
      payments: 'id, collector_id, [collector_id+synced], [collector_id+paid_on], client_id',
      payouts: 'id, collector_id, [collector_id+synced], client_id',
    });
    // Liens des reçus QR
    this.version(3).stores({
      receipt_links: 'id, collector_id, [collector_id+synced], client_id',
    });
  }
}

export const db = new TontinierDB();

/** Ordre important : un versement ou un lien de reçu référence un client. */
export const SYNCED_TABLES = ['clients', 'payments', 'payouts', 'receipt_links'] as const;
export type SyncedTable = (typeof SYNCED_TABLES)[number];

export function newId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export async function getMeta(key: string): Promise<string | null> {
  return (await db.meta.get(key))?.value ?? null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value });
}
