'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { PASSWORD_MIN } from '@/lib/password';
import { clearPin } from '@/lib/pin';
import { AuthShell, Notice, PasswordField, SubmitButton } from '@/components/auth-ui';
import { setLoginReason } from '@/components/access-gate';

type Stage = 'checking' | 'ready' | 'invalid';

export default function NouveauMotDePassePage() {
  const { user, exchangeCode, updatePassword, signOut } = useAuth();
  const router = useRouter();
  const [stage, setStage] = useState<Stage>('checking');
  const [linkError, setLinkError] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  // Le lien de l'e-mail arrive avec ?code=… : on l'échange une seule fois, puis on l'efface de l'adresse
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const code = new URLSearchParams(window.location.search).get('code');
    window.history.replaceState(null, '', '/nouveau-mot-de-passe');
    const run = code
      ? exchangeCode(code)
      : Promise.resolve({ ok: false as const, error: 'Lien incomplet. Refaites une demande depuis « Mot de passe oublié ».' });
    run.then((r) => {
      if (r.ok) setStage('ready');
      else {
        setLinkError(r.error);
        setStage('invalid');
      }
    });
  }, [exchangeCode]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await updatePassword(password);
    if (!r.ok) {
      setBusy(false);
      setError(r.error);
      return;
    }
    // Nouveau départ propre : PIN effacé, reconnexion avec le nouveau mot de passe
    if (user) clearPin(user.id);
    await signOut();
    setLoginReason('password');
    router.replace('/connexion');
  };

  return (
    <AuthShell title="Nouveau mot de passe" subtitle="Choisissez un mot de passe que vous n’utilisez nulle part ailleurs.">
      {stage === 'checking' && (
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Vérification du lien…
        </div>
      )}
      {stage === 'invalid' && (
        <div className="space-y-5">
          <Notice>{linkError}</Notice>
          <Link href="/mot-de-passe-oublie" className="btn-primary">
            Recevoir un nouveau lien
          </Link>
        </div>
      )}
      {stage === 'ready' && (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <PasswordField
            label="Nouveau mot de passe"
            autoComplete="new-password"
            hint={`${PASSWORD_MIN} caractères minimum, avec des lettres et des chiffres.`}
            maxLength={72}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && <Notice>{error}</Notice>}
          <SubmitButton busy={busy}>Enregistrer</SubmitButton>
        </form>
      )}
    </AuthShell>
  );
}
