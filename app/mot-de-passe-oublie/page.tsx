'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { AuthShell, Field, Notice, SubmitButton } from '@/components/auth-ui';

export default function MotDePasseOubliePage() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await requestPasswordReset(email);
    setBusy(false);
    if (r.ok) setSent(true);
    else setError(r.error);
  };

  return (
    <AuthShell
      title="Mot de passe oublié"
      subtitle="Recevez un lien par e-mail pour choisir un nouveau mot de passe."
    >
      {sent ? (
        <div className="space-y-5">
          {/* Même message que le compte existe ou non : rien n'est révélé */}
          <Notice tone="info">
            Si un compte existe pour cette adresse, un lien vient d’être envoyé. Ouvrez-le sur ce téléphone.
          </Notice>
          <Link href="/connexion" className="btn-primary">
            Retour à la connexion
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field
            label="Adresse e-mail"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="vous@exemple.com"
            maxLength={254}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {error && <Notice>{error}</Notice>}
          <SubmitButton busy={busy}>Envoyer le lien</SubmitButton>
          <p className="pt-1 text-center text-sm text-muted-foreground">
            <Link href="/connexion" className="link">
              Retour à la connexion
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
