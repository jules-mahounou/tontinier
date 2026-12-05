'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';

// Écran provisoire : le design viendra à l'étape suivante.
export default function Connexion() {
  const { user, loading, signIn } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace('/carnet');
  }, [loading, user, router]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await signIn(email, password);
    setPassword('');
    setBusy(false);
    if (!r.ok) setError(r.error);
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-orange.png" alt="Tontinier" className="mx-auto h-20 w-auto" />
      <form onSubmit={submit} className="flex flex-col gap-3" autoComplete="on">
        <label className="flex flex-col gap-1 text-sm font-medium">
          E-mail
          <input
            type="email"
            inputMode="email"
            autoComplete="username"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-3 text-base"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Mot de passe
          <input
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-3 text-base"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-60"
        >
          {busy ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>
    </main>
  );
}
