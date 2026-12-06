'use client';

import { useEffect, useRef, useState } from 'react';
import { useSync } from '@/components/sync-provider';
import { LogoLoader } from '@/components/logo-loader';

/**
 * « Tirer pour actualiser » (téléphone) avec le logo animé, à la place de
 * l'indicateur du navigateur. Actualiser = sauvegarder et récupérer les
 * dernières données (synchro), sans recharger la page.
 */

const THRESHOLD = 72;
const MAX = 110;
const MIN_SPIN_MS = 900;

export function PullToRefresh() {
  const { syncNow } = useSync();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const pullRef = useRef(0);
  const busy = useRef(false);

  useEffect(() => {
    // Désactive le « tirer pour actualiser » du navigateur dans l'app (on fournit le nôtre)
    const html = document.documentElement;
    const previous = html.style.overscrollBehaviorY;
    html.style.overscrollBehaviorY = 'contain';

    const onStart = (e: TouchEvent) => {
      if (busy.current || window.scrollY > 0 || e.touches.length !== 1) return;
      // Pas pendant une fenêtre ouverte ou une liste déroulante
      if ((e.target as HTMLElement).closest('[role="dialog"], [role="listbox"]')) return;
      start.current = e.touches[0].clientY;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const dy = e.touches[0].clientY - start.current;
      if (dy <= 0 || window.scrollY > 0) {
        if (pullRef.current) setPull((pullRef.current = 0));
        return;
      }
      // Résistance : plus on tire, plus c'est dur
      const next = Math.min(MAX, dy * 0.5);
      pullRef.current = next;
      setDragging(true);
      setPull(next);
    };
    const onEnd = async () => {
      if (start.current === null) return;
      start.current = null;
      setDragging(false);
      if (pullRef.current < THRESHOLD) {
        setPull((pullRef.current = 0));
        return;
      }
      busy.current = true;
      setRefreshing(true);
      setPull((pullRef.current = 64));
      const t0 = Date.now();
      try {
        await syncNow();
      } finally {
        await new Promise((r) => setTimeout(r, Math.max(0, MIN_SPIN_MS - (Date.now() - t0))));
        setRefreshing(false);
        setPull((pullRef.current = 0));
        busy.current = false;
      }
    };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      html.style.overscrollBehaviorY = previous;
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, [syncNow]);

  const progress = Math.min(1, pull / THRESHOLD);
  if (pull === 0 && !refreshing) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem+4rem)] z-30 flex justify-center md:hidden"
      style={{ height: pull, transition: dragging ? undefined : 'height 300ms cubic-bezier(0.32,0.72,0,1)' }}
    >
      <div
        className="mt-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-background shadow-lg ring-1 ring-black/5 dark:ring-white/10"
        style={{ opacity: refreshing ? 1 : progress, transform: `scale(${0.6 + 0.4 * progress})` }}
      >
        {refreshing ? (
          <LogoLoader className="h-7" label="Actualisation…" />
        ) : (
          // Avant le seuil : logo immobile (pas encore d'action)
          <span className="h-7 [&_.logo-coin]:animate-none">
            <LogoLoader className="h-7" label="Tirez pour actualiser" />
          </span>
        )}
      </div>
    </div>
  );
}
