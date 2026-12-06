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
import { PROFILE_DETAIL_KEYS, type Profile } from '@/lib/types';

export default function ProfilPage() {
  const { user, profile } = useAuth();
  if (!user) return null;
  return (
    <main className="mx-auto max-w-2xl">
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

type DetailKey = (typeof PROFILE_DETAIL_KEYS)[number];

function ProfileForm({ userId, profile }: { userId: string; profile: Profile | null }) {
  const [v, setV] = useState(() => ({
    full_name: profile?.full_name ?? '',
    phone: profile?.phone ?? '',
    ...(Object.fromEntries(PROFILE_DETAIL_KEYS.map((k) => [k, profile?.[k] ?? ''])) as Record<DetailKey, string>),
  }));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));
  const filled = PROFILE_DETAIL_KEYS.filter((k) => v[k].trim()).length;

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError(null);
        const r = await updateProfile(userId, v);
        setBusy(false);
        if (!r.ok) setError(r.error);
        else toast('Profil enregistré');
      }}
    >
      <section>
        <h2 className="mb-2 px-1 text-sm font-bold text-foreground">Vous</h2>
        <div className="stack">
          <Field label="Nom complet" autoComplete="name" maxLength={80} value={v.full_name} onChange={set('full_name')} />
          <Field label="Téléphone" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} value={v.phone} onChange={set('phone')} />
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-baseline justify-between px-1">
          <h2 className="text-sm font-bold text-foreground">Votre activité</h2>
          <span className="text-xs text-muted-foreground">Facultatif · {filled}/{PROFILE_DETAIL_KEYS.length} renseignés</span>
        </div>
        <div className="stack">
          <Field label="Nom de la tontine" placeholder="Ex. : Tontine Espoir de Gbégamey" maxLength={80} value={v.business_name} onChange={set('business_name')} />
          <div className="row">
            <Field label="Ville" placeholder="Cotonou" maxLength={60} value={v.city} onChange={set('city')} />
            <Field label="Quartier ou zone" placeholder="Gbégamey" maxLength={80} value={v.area} onChange={set('area')} />
          </div>
          <Field label="Adresse ou repère" placeholder="Marché, boutique, carrefour…" maxLength={160} value={v.address} onChange={set('address')} />
          <Field label="Jours et heures de passage" placeholder="Lun–Sam, 7 h–12 h" maxLength={80} value={v.collection_hours} onChange={set('collection_hours')} />
        </div>
      </section>

      <section>
        <h2 className="mb-2 px-1 text-sm font-bold text-foreground">Pour vous joindre ou vous payer</h2>
        <div className="row">
          <Field label="WhatsApp" type="tel" inputMode="tel" placeholder="Si différent" maxLength={20} value={v.whatsapp} onChange={set('whatsapp')} />
          <Field label="Mobile Money" type="tel" inputMode="tel" placeholder="Pour les versements" maxLength={20} value={v.momo_number} onChange={set('momo_number')} />
        </div>
      </section>

      <section>
        <h2 className="mb-2 px-1 text-sm font-bold text-foreground">Reçus de vos clients</h2>
        <Field
          label="Message en bas des reçus"
          placeholder="Ex. : Merci de votre confiance. Remise le dernier jour du cycle."
          maxLength={200}
          value={v.receipt_note}
          onChange={set('receipt_note')}
          hint="Votre nom, votre téléphone et le nom de la tontine apparaîtront aussi sur les reçus."
        />
      </section>

      {error && <Notice>{error}</Notice>}
      <SubmitButton busy={busy}>Enregistrer le profil</SubmitButton>
    </form>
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
          className="mt-3 inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold text-foreground disabled:opacity-50"
          style={{ background: 'var(--field)' }}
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
      <div className="stack">
        <button type="button" onClick={() => void leave(false)} className="tile flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium text-foreground">
          <LogOut className="h-4 w-4 text-muted-foreground" /> Se déconnecter
        </button>
        {confirmWipe ? (
          <div className="tile p-4">
            <p className="text-sm text-foreground">
              Vos données seront effacées de <b>ce téléphone</b> uniquement. Elles restent sauvegardées en ligne et
              reviennent à la prochaine connexion.
            </p>
            {pending > 0 && <p className="mt-2 text-sm font-semibold text-destructive">{pending} modification(s) pas encore sauvegardée(s) : connectez-vous à internet d’abord.</p>}
            <div className="row mt-3">
              <button type="button" onClick={() => setConfirmWipe(false)} className="btn-soft h-11 text-sm">
                Annuler
              </button>
              <button type="button" onClick={() => void leave(true)} disabled={pending > 0} className="btn-danger h-11 text-sm">
                Effacer et sortir
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmWipe(true)} className="tile flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium text-destructive">
            <Trash2 className="h-4 w-4" /> Se déconnecter et effacer ce téléphone
          </button>
        )}
      </div>
      {error && <div className="mt-3"><Notice>{error}</Notice></div>}
    </>
  );
}
