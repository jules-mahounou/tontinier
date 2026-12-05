'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '@/lib/auth-context';
import { db } from '@/lib/local-db';
import { countPending } from '@/lib/store';
import { syncAll, lastSyncKey } from '@/lib/sync';

interface SyncContextType {
  online: boolean;
  /** Modifications locales pas encore envoyées */
  pending: number;
  syncing: boolean;
  lastSyncAt: string | null;
  error: string | null;
  /** Réseau + session valide */
  canSync: boolean;
  syncNow: () => Promise<void>;
}

const SyncContext = createContext<SyncContextType>({
  online: true,
  pending: 0,
  syncing: false,
  lastSyncAt: null,
  error: null,
  canSync: false,
  syncNow: async () => {},
});

function subscribeOnline(cb: () => void) {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
}

const AUTO_SYNC_INTERVAL_MS = 60_000;
const DEBOUNCE_MS = 1_500;

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user, session } = useAuth();
  const userId = user?.id;
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pending = useLiveQuery(() => (userId ? countPending(userId) : 0), [userId]) ?? 0;
  const lastSyncAt =
    useLiveQuery(async () => (userId ? ((await db.meta.get(lastSyncKey(userId)))?.value ?? null) : null), [userId]) ?? null;

  const canSync = online && !!session && !!userId && session.user.id === userId;
  const canSyncRef = useRef(canSync);
  useEffect(() => {
    canSyncRef.current = canSync;
  }, [canSync]);

  const syncNow = useCallback(async () => {
    if (!userId || !canSyncRef.current) return;
    setSyncing(true);
    try {
      await syncAll(userId);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur de synchronisation');
    } finally {
      setSyncing(false);
    }
  }, [userId]);

  // Dès que c'est possible (ouverture, retour du réseau, jeton renouvelé)
  useEffect(() => {
    if (!canSync) return;
    const t = setTimeout(syncNow, 0);
    return () => clearTimeout(t);
  }, [canSync, syncNow]);

  // Peu après chaque saisie
  useEffect(() => {
    if (!canSync || pending === 0) return;
    const t = setTimeout(syncNow, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [pending, canSync, syncNow]);

  // Filet de sécurité : régulièrement, et au retour au premier plan (iPhone : pas de synchro en arrière-plan)
  useEffect(() => {
    const id = setInterval(syncNow, AUTO_SYNC_INTERVAL_MS);
    const onVisible = () => document.visibilityState === 'visible' && void syncNow();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [syncNow]);

  return (
    <SyncContext.Provider value={{ online, pending, syncing, lastSyncAt, error, canSync, syncNow }}>
      {children}
    </SyncContext.Provider>
  );
}

export function useSync() {
  return useContext(SyncContext);
}
