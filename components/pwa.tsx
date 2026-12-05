'use client';

import { useEffect } from 'react';

/** L'app tourne-t-elle en mode installé (écran d'accueil) ? */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

/**
 * Demande au navigateur de ne pas effacer la base locale (IndexedDB).
 * Important sur iPhone : Safari peut vider les données d'un site peu utilisé.
 * Renvoie true si le stockage est protégé.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? 'dev';

export function ServiceWorkerRegister() {
  useEffect(() => {
    void requestPersistentStorage();
    if (!('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return;

    const hadController = !!navigator.serviceWorker.controller;
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing || !hadController) return;
      refreshing = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register(`/sw.js?v=${encodeURIComponent(BUILD_ID)}`, { scope: '/' })
      .then((reg) => {
        // Nouvelle version prête : on l'active (le design ajoutera un bandeau « mise à jour »)
        const activate = (w: ServiceWorker | null) => {
          if (w && navigator.serviceWorker.controller) w.postMessage('SKIP_WAITING');
        };
        if (reg.waiting) activate(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          w?.addEventListener('statechange', () => {
            if (w.state === 'installed') activate(w);
          });
        });
      })
      .catch(() => {
        /* pas de mode hors ligne, l'app fonctionne quand même en ligne */
      });
  }, []);

  return null;
}
