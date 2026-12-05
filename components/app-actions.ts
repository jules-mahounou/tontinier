'use client';

import { useSyncExternalStore } from 'react';

/**
 * Fenêtres globales de l'app (recherche, nouveau client) : n'importe quel écran
 * peut les ouvrir, elles sont affichées une seule fois par AppFrame.
 */

type Panel = { kind: 'search' } | { kind: 'new-client'; name?: string } | null;

let panel: Panel = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function openSearch() {
  panel = { kind: 'search' };
  emit();
}

export function openNewClient(name?: string) {
  panel = { kind: 'new-client', name };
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
