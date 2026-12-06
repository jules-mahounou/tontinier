'use client';

import { db, newId, nowIso } from './local-db';
import { SITE } from './site';
import { isUuid } from './validation';
import type { ReceiptLink } from './types';

/**
 * Reçus QR : chaque client a un lien secret (jeton aléatoire). Le QR mène à
 * /recu?t=<jeton>&p=<versement>, que le client ouvre sans compte. Le serveur
 * (fonction get_receipt) ne renvoie que la carte de CE client.
 * Le jeton est tiré sur le téléphone : ça marche hors ligne, le lien devient
 * actif dès la synchronisation.
 */

export const TOKEN_RE = /^[A-Za-z0-9_-]{32,64}$/;

/** 24 octets aléatoires (192 bits) → 32 caractères base64url. */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function receiptUrl(token: string, paymentId?: string | null, origin = typeof window !== 'undefined' ? window.location.origin : SITE.url): string {
  const u = new URL('/recu', origin);
  u.searchParams.set('t', token);
  if (paymentId && isUuid(paymentId)) u.searchParams.set('p', paymentId);
  return u.toString();
}

async function activeLink(collectorId: string, clientId: string) {
  const links = await db.receipt_links.where('client_id').equals(clientId).toArray();
  return links
    .filter((l) => l.collector_id === collectorId && !l.revoked_at && !l.deleted_at)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
}

/** Le lien actif du client, créé au besoin. */
export async function ensureReceiptLink(collectorId: string, clientId: string): Promise<ReceiptLink & { synced: 0 | 1 }> {
  return db.transaction('rw', db.receipt_links, db.clients, async () => {
    const existing = await activeLink(collectorId, clientId);
    if (existing) return existing;
    const client = await db.clients.get(clientId);
    if (!client || client.collector_id !== collectorId) throw new Error('Client introuvable');
    const now = nowIso();
    const link = {
      id: newId(),
      collector_id: collectorId,
      client_id: clientId,
      token: newToken(),
      created_at: now,
      updated_at: now,
      revoked_at: null,
      deleted_at: null,
      synced: 0 as const,
    };
    await db.receipt_links.add(link);
    return link;
  });
}

/** Désactive l'ancien lien (QR perdu, photo partagée…) et en crée un nouveau. */
export async function renewReceiptLink(collectorId: string, clientId: string) {
  await db.transaction('rw', db.receipt_links, async () => {
    const old = await activeLink(collectorId, clientId);
    if (old) {
      const now = nowIso();
      await db.receipt_links.update(old.id, { revoked_at: now, updated_at: now, synced: 0 });
    }
  });
  return ensureReceiptLink(collectorId, clientId);
}
