'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MailCheck } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { PASSWORD_MIN } from '@/lib/password';
import { AuthShell, Field, Notice, PasswordField, SubmitButton } from '@/components/auth-ui';

export default function InscriptionPage() {
  const { user, loading, signUp } = useAuth();
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) router.replace('/carnet');
  }, [loading, user, router]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!phone.trim()) {
      setError('Indiquez votre numéro de téléphone.');
      return;
    }
    setBusy(true);
    setError(null);
    const r = await signUp({ fullName, phone, email, password });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setPassword('');
    if (r.value === 'signed_in') router.replace('/carnet');
    else setSentTo(email.trim().toLowerCase());
  };

  if (sentTo) {
    return (
      <AuthShell title="Vérifiez vos e-mails" subtitle="Dernière étape avant d’ouvrir votre carnet.">
        <div className="space-y-5">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <MailCheck className="h-7 w-7" />
          </div>
          <p className="text-sm leading-relaxed text-foreground">
            Nous avons envoyé un lien de confirmation à <b className="break-all">{sentTo}</b>. Ouvrez-le sur ce
            téléphone pour activer votre compte.
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Rien reçu après quelques minutes ? Regardez dans les courriers indésirables (spam).
          </p>
          <Link href="/connexion" className="btn-primary">
            J’ai confirmé, me connecter
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Créer votre compte" subtitle="Votre carnet de tontine, prêt en deux minutes.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="stack">
          <Field
            label="Nom complet"
            autoComplete="name"
            placeholder="Ex. : Koffi Agbo"
            maxLength={80}
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
          <Field
            label="Téléphone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+229 01 00 00 00 00"
            maxLength={20}
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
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
          <PasswordField
            label="Mot de passe"
            autoComplete="new-password"
            hint={`${PASSWORD_MIN} caractères minimum, avec des lettres et des chiffres.`}
            maxLength={72}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && <Notice>{error}</Notice>}
        <SubmitButton busy={busy}>{busy ? 'Création…' : 'Créer mon compte'}</SubmitButton>
        <p className="pt-1 text-center text-sm text-muted-foreground">
          Déjà inscrit ?{' '}
          <Link href="/connexion" className="link">
            Se connecter
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
