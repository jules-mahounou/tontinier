'use client';

import { useSyncExternalStore } from 'react';

/**
 * Fenêtres globales de l'app (recherche, nouveau client) : n'importe quel écran
 * peut les ouvrir, elles sont affichées une seule fois par AppFrame.
 */

type Panel = { kind: 'new-client'; name?: string } | { kind: 'receipt'; clientId: string; paymentId?: string } | null;

let panel: Panel = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Met le curseur dans la recherche de l'en-tête (elle s'ouvre sous le champ). */
export const FOCUS_SEARCH_EVENT = 'tontinier:focus-search';
export function openSearch() {
  window.dispatchEvent(new Event(FOCUS_SEARCH_EVENT));
}

export function openNewClient(name?: string) {
  panel = { kind: 'new-client', name };
  emit();
}

/** QR du reçu : la carte du client, et le versement mis en avant s'il y en a un. */
export function openReceipt(clientId: string, paymentId?: string) {
  panel = { kind: 'receipt', clientId, paymentId };
  emit();
}

export function closePanel() {
  panel = null;
  emit();
}

export function usePanel(): Panel {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => panel,
    () => null
  );
}
