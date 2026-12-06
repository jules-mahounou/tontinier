'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { ChromeArcs } from '@/components/chrome-arcs';
import { LogoLoader } from '@/components/logo-loader';

const MIN_SPLASH_MS = 1200;

/**
 * Écran de démarrage de l'app installée (start_url du manifest).
 * Reçoit aussi le lien de confirmation d'e-mail (?code=…) : ouvre la session,
 * puis envoie vers le carnet (le PIN y est demandé) ou la connexion.
 */
export default function StartPage() {
  const router = useRouter();
  const { user, loading, exchangeCode } = useAuth();
  const [minElapsed, setMinElapsed] = useState(false);
  const [exchanging, setExchanging] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setMinElapsed(true), MIN_SPLASH_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (!code && !params.has('error')) return;
    window.history.replaceState(null, '', '/start');
    if (!code) return;
    const t = setTimeout(() => {
      setExchanging(true);
      exchangeCode(code).finally(() => setExchanging(false));
    }, 0);
    return () => clearTimeout(t);
  }, [exchangeCode]);

  useEffect(() => {
    if (minElapsed && !loading && !exchanging) router.replace(user ? '/carnet' : '/connexion');
  }, [minElapsed, loading, exchanging, user, router]);

  return (
    <div className="fixed inset-0 isolate flex flex-col items-center justify-center bg-background">
      <ChromeArcs className="-z-10" />
      <div className="glass flex h-36 w-36 items-center justify-center rounded-[2.25rem] animate-in fade-in zoom-in-90 duration-700">
        <LogoLoader className="h-20" label="Ouverture de Tontinier…" />
      </div>
      <p className="mt-6 text-lg font-black tracking-tight text-foreground animate-in fade-in duration-1000">Tontinier</p>
      <p className="mt-1 text-sm text-muted-foreground animate-in fade-in duration-1000">Le carnet digital du collecteur</p>
      <div className="absolute bottom-[max(3rem,env(safe-area-inset-bottom))] flex gap-1.5" aria-hidden>
        {[0, 150, 300].map((d) => (
          <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-primary" style={{ animationDelay: `${d}ms` }} />
        ))}
      </div>
    </div>
  );
}
