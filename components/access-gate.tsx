'use client';

import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { dayKey } from '@/lib/dates';
import { clearPin, hasPin, isUnlockedToday, isWeakPin, setPin, verifyPin } from '@/lib/pin';
import { PinPad } from '@/components/pin-pad';

/* ── Motif affiché sur la page de connexion (passé hors de l'URL) ── */

const LOGIN_REASON_KEY = 'tontinier:loginReason';
export type LoginReason = 'reset' | 'locked' | 'password';

export function setLoginReason(reason: LoginReason) {
  try {
    sessionStorage.setItem(LOGIN_REASON_KEY, reason);
  } catch {
    /* ignoré */
  }
}

let takenReason: LoginReason | null | undefined;
/** Lu une seule fois puis effacé. */
export function takeLoginReason(): LoginReason | null {
  if (typeof window === 'undefined') return null;
  if (takenReason !== undefined) return takenReason;
  try {
    const r = sessionStorage.getItem(LOGIN_REASON_KEY);
    sessionStorage.removeItem(LOGIN_REASON_KEY);
    takenReason = r === 'reset' || r === 'locked' || r === 'password' ? r : null;
  } catch {
    takenReason = null;
  }
  return takenReason;
}

/* ── Jour courant, réévalué régulièrement (passage de minuit) ── */

function subscribeDay(cb: () => void) {
  const id = setInterval(cb, 30_000);
  document.addEventListener('visibilitychange', cb);
  return () => {
    clearInterval(id);
    document.removeEventListener('visibilitychange', cb);
  };
}

export function useToday(): string {
  return useSyncExternalStore(subscribeDay, () => dayKey(), () => '');
}

/**
 * Accès au carnet :
 *   1. créer le code PIN (première fois sur ce téléphone) ;
 *   2. saisir le code PIN (une fois par jour) ;
 *   3. le carnet.
 */
export function AccessGate({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const { user } = useAuth();
  const today = useToday();
  const [version, setVersion] = useState(0); // relit le stockage après une action
  const refresh = () => setVersion((v) => v + 1);

  if (!user || !today) return <>{fallback}</>;
  void version;

  if (!hasPin(user.id)) return <CreatePin userId={user.id} onDone={refresh} />;
  if (!isUnlockedToday(user.id)) return <EnterPin userId={user.id} onDone={refresh} />;
  return <>{children}</>;
}

function CreatePin({ userId, onDone }: { userId: string; onDone: () => void }) {
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handle = async (pin: string) => {
    if (first === null) {
      if (isWeakPin(pin)) {
        setError('Code trop simple (12345, 11111…). Choisissez-en un autre.');
        return;
      }
      setError('');
      setFirst(pin);
      return;
    }
    if (pin !== first) {
      setFirst(null);
      setError('Les deux codes sont différents. Recommencez.');
      return;
    }
    setBusy(true);
    await setPin(userId, pin);
    await verifyPin(userId, pin); // ouvre la journée
    setBusy(false);
    onDone();
  };

  return (
    <PinPad
      title={first === null ? 'Créez votre code PIN' : 'Confirmez le code'}
      subtitle={
        first === null
          ? '5 chiffres, différents de votre mot de passe. Il protège votre carnet sur ce téléphone.'
          : 'Saisissez le même code une seconde fois.'
      }
      error={error}
      busy={busy}
      onComplete={handle}
    />
  );
}

function EnterPin({ userId, onDone }: { userId: string; onDone: () => void }) {
  const { signOut } = useAuth();
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const forgot = async () => {
    clearPin(userId);
    setLoginReason('reset');
    await signOut();
    router.replace('/connexion');
  };

  const handle = async (pin: string) => {
    setBusy(true);
    const res = await verifyPin(userId, pin);
    setBusy(false);
    if (res.ok) onDone();
    else if (res.locked) {
      setLoginReason('locked');
      await signOut();
      router.replace('/connexion');
    } else {
      setError(`Code incorrect. ${res.remaining} essai${res.remaining > 1 ? 's' : ''} restant${res.remaining > 1 ? 's' : ''}.`);
    }
  };

  return (
    <PinPad
      title="Votre code PIN"
      subtitle="Pour ouvrir votre carnet aujourd’hui."
      error={error}
      busy={busy}
      onComplete={handle}
      footer={
        <button type="button" onClick={forgot} className="text-sm text-muted-foreground underline underline-offset-4">
          Code oublié ? Se reconnecter
        </button>
      }
    />
  );
}
