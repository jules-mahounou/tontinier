'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './local-db';
import type { Client, Payment, Payout } from './types';

/** Lectures en direct de la base locale : l'écran se met à jour à chaque saisie ou synchro. */

export function useClients(collectorId: string | undefined): Client[] | undefined {
  return useLiveQuery(
    async () => (collectorId ? db.clients.where('collector_id').equals(collectorId).toArray() : []),
    [collectorId]
  );
}

export function usePayments(collectorId: string | undefined): Payment[] | undefined {
  return useLiveQuery(
    async () => (collectorId ? db.payments.where('collector_id').equals(collectorId).toArray() : []),
    [collectorId]
  );
}

export function usePayouts(collectorId: string | undefined): Payout[] | undefined {
  return useLiveQuery(
    async () => (collectorId ? db.payouts.where('collector_id').equals(collectorId).toArray() : []),
    [collectorId]
  );
}

export function useClient(collectorId: string | undefined, id: string | null): Client | null | undefined {
  return useLiveQuery(async () => {
    if (!collectorId || !id) return null;
    const c = await db.clients.get(id);
    return c && c.collector_id === collectorId ? c : null;
  }, [collectorId, id]);
}

export function useClientPayments(clientId: string | null): Payment[] | undefined {
  return useLiveQuery(async () => (clientId ? db.payments.where('client_id').equals(clientId).toArray() : []), [clientId]);
}

export function useClientPayouts(clientId: string | null): Payout[] | undefined {
  return useLiveQuery(async () => (clientId ? db.payouts.where('client_id').equals(clientId).toArray() : []), [clientId]);
}
