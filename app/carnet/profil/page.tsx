'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, RefreshCw, Trash2 } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useSync } from '@/components/sync-provider';
import { updateProfile } from '@/lib/store';
import { Field, Notice, SubmitButton } from '@/components/auth-ui';
import { Card, PageHeader, SectionTitle } from '@/components/carnet-ui';
import { ThemeToggle } from '@/components/theme';
import { toast } from '@/components/toast';
import type { Profile } from '@/lib/types';

export default function ProfilPage() {
  const { user, profile } = useAuth();
  if (!user) return null;
  return (
    <main>
      <PageHeader title="Profil" subtitle={user.email} />
      <ProfileForm key={profile?.updated_at ?? 'vide'} userId={user.id} profile={profile} />
      <SyncSection />
      <SectionTitle title="Affichage" />
      <Card className="flex items-center justify-between px-4 py-3">
        <span className="text-sm font-medium text-foreground">Mode clair / sombre</span>
        <ThemeToggle />
      </Card>
      <AccountSection />
      <p className="mt-10 text-center text-xs text-muted-foreground">Tontinier · version {process.env.NEXT_PUBLIC_APP_VERSION}</p>
    </main>
  );
}

function ProfileForm({ userId, profile }: { userId: string; profile: Profile | null }) {
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <Card className="p-5">
      <form
        noValidate
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError(null);
          const r = await updateProfile(userId, { full_name: fullName, phone });
          setBusy(false);
          if (!r.ok) setError(r.error);
          else toast('Profil enregistré');
        }}
      >
        <Field label="Nom complet" autoComplete="name" maxLength={80} value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <Field
          label="Téléphone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={20}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          hint="Affiché sur les reçus de vos clients."
        />
        {error && <Notice>{error}</Notice>}
        <SubmitButton busy={busy}>Enregistrer</SubmitButton>
      </form>
    </Card>
  );
}

function SyncSection() {
  const { online, pending, syncing, lastSyncAt, error, canSync, syncNow } = useSync();
  const last = lastSyncAt
    ? new Date(lastSyncAt).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : 'jamais';

  return (
    <>
      <SectionTitle title="Sauvegarde en ligne" />
      <Card className="p-4">
        <p className="text-sm text-foreground">
          {!online
            ? 'Hors ligne : vos saisies sont gardées sur ce téléphone.'
            : pending
              ? `${pending} modification${pending > 1 ? 's' : ''} en attente d’envoi.`
              : 'Tout est sauvegardé.'}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">Dernière sauvegarde : {last}</p>
        {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
        <button
          type="button"
          onClick={() => void syncNow()}
          disabled={!canSync || syncing}
          className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--glass-line)] px-4 text-sm font-semibold text-foreground disabled:opacity-50"
        >
          <RefreshCw className={syncing ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} /> Sauvegarder maintenant
        </button>
      </Card>
    </>
  );
}

function AccountSection() {
  const { signOut } = useAuth();
  const { pending } = useSync();
  const router = useRouter();
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const leave = async (wipe: boolean) => {
    setError(null);
    const r = await signOut({ wipe });
    if (!r.ok) return setError(r.error);
    router.replace('/connexion');
  };

  return (
    <>
      <SectionTitle title="Compte" />
      <Card className="divide-y divide-[var(--glass-line)]">
        <button type="button" onClick={() => void leave(false)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium text-foreground">
          <LogOut className="h-4 w-4 text-muted-foreground" /> Se déconnecter
        </button>
        {confirmWipe ? (
          <div className="p-4">
            <p className="text-sm text-foreground">
              Vos données seront effacées de <b>ce téléphone</b> uniquement. Elles restent sauvegardées en ligne et
              reviennent à la prochaine connexion.
            </p>
            {pending > 0 && <p className="mt-2 text-sm font-semibold text-destructive">{pending} modification(s) pas encore sauvegardée(s) : connectez-vous à internet d’abord.</p>}
            <div className="mt-3 flex gap-3">
              <button type="button" onClick={() => setConfirmWipe(false)} className="h-11 flex-1 rounded-xl border border-[var(--glass-line)] text-sm font-semibold text-muted-foreground">
                Annuler
              </button>
              <button type="button" onClick={() => void leave(true)} disabled={pending > 0} className="h-11 flex-1 rounded-xl bg-destructive text-sm font-semibold text-destructive-foreground disabled:opacity-50">
                Effacer et sortir
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmWipe(true)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium text-destructive">
            <Trash2 className="h-4 w-4" /> Se déconnecter et effacer ce téléphone
          </button>
        )}
      </Card>
      {error && <div className="mt-3"><Notice>{error}</Notice></div>}
    </>
  );
}
