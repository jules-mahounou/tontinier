'use client';

import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { AuthShell, Field, Notice, PasswordField, SubmitButton } from '@/components/auth-ui';
import { takeLoginReason } from '@/components/access-gate';

const REASONS = {
  reset: 'Code PIN effacé. Reconnectez-vous, puis choisissez un nouveau code.',
  locked: 'Trop d’erreurs de code PIN. Par sécurité, reconnectez-vous avec votre mot de passe.',
  password: 'Mot de passe modifié. Connectez-vous avec le nouveau.',
} as const;

const noop = () => () => {};

export default function ConnexionPage() {
  const { user, loading, signIn } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const reason = useSyncExternalStore(noop, takeLoginReason, () => null);
  const info = reason ? REASONS[reason] : null;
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
    setBusy(false);
    if (r.ok) router.replace('/carnet');
    else {
      setPassword('');
      setError(r.error);
    }
  };

  return (
    <AuthShell title="Bon retour" subtitle="Connectez-vous pour ouvrir votre carnet.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {info && <Notice tone="info">{info}</Notice>}
        <div className="stack">
          <Field
            label="Adresse e-mail"
            type="email"
            inputMode="email"
            autoComplete="username"
            placeholder="vous@exemple.com"
            maxLength={254}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <PasswordField
            label="Mot de passe"
            autoComplete="current-password"
            maxLength={128}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="-mt-1 text-right">
          <Link href="/mot-de-passe-oublie" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
            Mot de passe oublié ?
          </Link>
        </div>
        {error && <Notice>{error}</Notice>}
        <SubmitButton busy={busy}>{busy ? 'Connexion…' : 'Se connecter'}</SubmitButton>
        <p className="pt-1 text-center text-sm text-muted-foreground">
          Pas encore de compte ?{' '}
          <Link href="/inscription" className="link">
            Créer un compte
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
