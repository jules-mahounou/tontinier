import type { Metadata } from 'next';
import Link from 'next/link';
import { Check, Clock3 } from 'lucide-react';
import { SITE } from '@/lib/site';
import { InstallCTA, StandaloneRedirect } from '@/components/install-cta';
import { ChromeArcs } from '@/components/chrome-arcs';
import { Logo, LogoMark } from '@/components/logo';
import { ThemeToggle } from '@/components/theme';

export const metadata: Metadata = {
  title: { absolute: SITE.title },
  description: SITE.description,
  alternates: { canonical: '/' },
};

/*
 * Mosaïque « Votre carnet, en mieux » (4 colonnes sur ordinateur).
 * Aplats : orange du logo, noir, blanc, et orange en transparence. Les tuiles « wide » font 2 colonnes.
 */
type Tone = 'orange' | 'ink' | 'paper' | 'soft';
const FEATURES: { kicker: string; title: string; text: string; tone: Tone; wide?: boolean }[] = [
  {
    kicker: 'Sans réseau',
    title: 'Marche sans internet',
    text: 'Notez les cotisations même sans connexion. Tout reste sur le téléphone et se sauvegarde en ligne dès que le réseau revient.',
    tone: 'orange',
    wide: true,
  },
  {
    kicker: '1 geste',
    title: 'Marquer payé',
    text: 'Cherchez le client, touchez « Payé ». La mise du jour est enregistrée.',
    tone: 'ink',
  },
  {
    kicker: 'En direct',
    title: 'Qui a payé aujourd’hui',
    text: 'La liste du jour se remplit pendant votre tournée.',
    tone: 'paper',
  },
  {
    kicker: 'Retards',
    title: 'Repérés tout seuls',
    text: 'Chaque client en retard, avec le nombre de mises qui manquent.',
    tone: 'ink',
  },
  {
    kicker: 'J · S · M',
    title: 'Vos encaissements',
    text: 'Ce que vous avez reçu aujourd’hui, cette semaine et ce mois.',
    tone: 'soft',
  },
  {
    kicker: 'Fin de cycle',
    title: 'Remises préparées',
    text: 'Qui doit récupérer sa cotisation bientôt, le montant à remettre et votre commission : tout est calculé.',
    tone: 'orange',
    wide: true,
  },
  {
    kicker: 'Preuve',
    title: 'Chaque versement tracé',
    text: 'Daté, enregistré, impossible à effacer. En cas de désaccord, l’historique parle pour vous.',
    tone: 'paper',
    wide: true,
  },
  {
    kicker: '5 chiffres',
    title: 'Code PIN et sauvegarde',
    text: 'Un code protège votre carnet chaque jour. Téléphone perdu ? Reconnectez-vous, tout revient.',
    tone: 'ink',
    wide: true,
  },
];

const TONES: Record<Tone, { tile: string; kicker: string; rule: string; text: string }> = {
  orange: { tile: 'bg-tontine-orange text-white', kicker: 'text-white', rule: 'bg-white/40', text: 'text-white/85' },
  ink: { tile: 'bg-black text-white dark:bg-white/[0.06]', kicker: 'text-white', rule: 'bg-white/25', text: 'text-white/70' },
  paper: {
    tile: 'bg-white text-black ring-1 ring-inset ring-black/[0.06] dark:bg-white dark:text-black',
    kicker: 'text-tontine-orange',
    rule: 'bg-black/10',
    text: 'text-black/60',
  },
  soft: {
    tile: 'bg-tontine-orange/10 text-foreground dark:bg-tontine-orange/15',
    kicker: 'text-tontine-orange',
    rule: 'bg-tontine-orange/25',
    text: 'text-muted-foreground',
  },
};

const STEPS: { n: string; title: string; text: string; tone: Tone }[] = [
  { n: '01', title: 'Installez l’app', text: 'Un geste depuis cette page : l’icône apparaît sur votre écran d’accueil.', tone: 'ink' },
  { n: '02', title: 'Créez votre compte', text: 'Nom, téléphone, e-mail et mot de passe, puis votre code PIN.', tone: 'orange' },
  { n: '03', title: 'Ajoutez vos clients', text: 'Reportez ce qui est déjà dans votre carnet : la collecte continue sans rien perdre.', tone: 'soft' },
];

/* ── Illustration : le carnet sur téléphone + un reçu (maquette, pas une capture) ── */

const DEMO = [
  { name: 'Awa Houénou', amount: '500 F', paid: true },
  { name: 'Koffi Agbo', amount: '1 000 F', paid: true },
  { name: 'Rachida Bello', amount: '500 F', paid: false },
  { name: 'Mathieu Dossou', amount: '2 000 F', paid: true },
];

function HeroIllustration() {
  return (
    <div className="relative mx-auto w-full max-w-[22rem] select-none" aria-hidden="true">
      {/* Téléphone */}
      <div className="relative rounded-[2.75rem] border-[6px] border-black bg-black shadow-[0_40px_90px_-30px_rgb(0_0_0/0.6)]">
        <div className="relative overflow-hidden rounded-[2.25rem] bg-white">
          <div className="mx-auto mt-2 h-5 w-24 rounded-full bg-black" />
          <div className="px-5 pb-6 pt-4 text-black">
            <div className="flex items-center justify-between">
              <span className="text-sm font-black tracking-tight">Carnet</span>
              <span className="rounded-full bg-black/5 px-2 py-0.5 text-[10px] font-medium text-black/60">À jour</span>
            </div>
            <div className="mt-4 rounded-2xl bg-tontine-orange p-4 text-white">
              <p className="text-[11px] font-medium text-white/80">Encaissé aujourd’hui</p>
              <p className="mt-1 text-2xl font-black tracking-tight">42 500 F</p>
              <div className="mt-3 flex gap-4 text-[10px] text-white/85">
                <span>
                  <b className="text-white">31</b> / 38 ont payé
                </span>
                <span>
                  <b className="text-white">4</b> en retard
                </span>
              </div>
            </div>
            <div className="mt-4 rounded-xl border border-black/10 px-3 py-2 text-[11px] text-black/40">Rechercher un client…</div>
            <ul className="mt-3 divide-y divide-black/5">
              {DEMO.map((c) => (
                <li key={c.name} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-xs font-semibold">{c.name}</p>
                    <p className="text-[10px] text-black/45">Mise {c.amount}</p>
                  </div>
                  {c.paid ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-tontine-orange/10 px-2 py-1 text-[10px] font-semibold text-tontine-orange">
                      <Check className="h-3 w-3" /> Payé
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/5 px-2 py-1 text-[10px] font-semibold text-black/60">
                      <Clock3 className="h-3 w-3" /> 2 j de retard
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Reçu en verre, posé sur le côté */}
      <div className="absolute -bottom-6 -left-6 w-44 rounded-2xl border border-white/20 bg-black/45 p-3.5 text-white shadow-2xl backdrop-blur-xl sm:-left-14">
        <p className="text-[10px] font-medium text-white/80">Reçu · Awa Houénou</p>
        <p className="mt-1 text-lg font-black">+ 500 F</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/25">
          <div className="h-full w-[61%] rounded-full bg-white" />
        </div>
        <p className="mt-1.5 text-[10px] text-white/80">19 mises sur 31</p>
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <StandaloneRedirect />

      {/* Hero : aplat orange */}
      <section className="bg-tontine-orange text-white">
        <div className="mx-auto max-w-6xl px-4 pb-20 pt-[max(1.5rem,env(safe-area-inset-top))] md:pb-28">
          <nav className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <LogoMark tone="white" className="h-9" />
              <span className="text-lg font-black tracking-tight">Tontinier</span>
            </div>
            <div className="flex items-center gap-4">
              <Link href="/connexion" className="text-sm font-semibold underline-offset-4 hover:underline">
                Se connecter
              </Link>
              <ThemeToggle className="border-white/30 bg-white/15 text-white" />
            </div>
          </nav>

          <div className="mt-12 grid items-center gap-16 md:mt-16 md:grid-cols-2 md:gap-8">
            <div>
              <p className="mb-5 inline-block rounded-full bg-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-tontine-orange">
                Pour les collecteurs de tontine
              </p>
              <h1 className="text-4xl font-black leading-[1.05] tracking-tight md:text-5xl lg:text-6xl">
                Le carnet digital des collecteurs de tontine
              </h1>
              <p className="mt-5 text-lg leading-relaxed text-white/85 md:text-xl">
                Enregistrez chaque cotisation en un geste. Tontinier vous montre qui a payé, qui est en retard et
                combien vous avez encaissé, même sans internet.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <InstallCTA />
                <Link href="/inscription" className="text-center text-sm text-white/85 underline underline-offset-4 sm:text-left">
                  ou créer un compte dans le navigateur
                </Link>
              </div>
            </div>
            <HeroIllustration />
          </div>
        </div>
      </section>

      {/* Fonctionnalités */}
      <section className="mx-auto max-w-6xl px-4 py-16 md:py-24">
        <h2 className="text-2xl font-black tracking-tight md:text-3xl">Votre carnet, en mieux</h2>
        <p className="mt-2 max-w-xl text-muted-foreground">Aussi simple qu’un cahier, avec les comptes faits pour vous.</p>
        <div className="mt-10 grid gap-[2px] sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => {
            const t = TONES[f.tone];
            return (
              <article
                key={f.title}
                className={`${t.tile} flex min-h-[15rem] p-7 md:p-8 ${
                  f.wide ? 'flex-col gap-5 sm:col-span-2 sm:flex-row sm:items-center sm:gap-8' : 'flex-col justify-center'
                }`}
              >
                <p
                  className={`${t.kicker} font-black leading-none tracking-tight ${
                    f.wide ? 'text-4xl sm:shrink-0 md:text-5xl' : 'text-3xl md:text-[2rem]'
                  }`}
                >
                  {f.kicker}
                </p>
                {!f.wide && <span className={`${t.rule} my-4 block h-px w-full`} aria-hidden="true" />}
                <div className={f.wide ? 'sm:max-w-xs' : ''}>
                  <h3 className="text-base font-bold leading-snug">{f.title}</h3>
                  <p className={`${t.text} mt-1.5 text-sm leading-relaxed`}>{f.text}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Étapes */}
      <section className="mx-auto max-w-6xl px-4 pb-16 md:pb-24">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="text-2xl font-black tracking-tight md:text-3xl">Prêt en 3 minutes</h2>
          <p className="text-muted-foreground">Trois étapes, et votre carnet est ouvert.</p>
        </div>
        <ol className="mt-10 grid gap-[2px] md:grid-cols-3">
          {STEPS.map((step) => {
            const t = TONES[step.tone];
            return (
              <li key={step.n} className={`${t.tile} flex min-h-[14rem] flex-col p-7 md:p-8`}>
                <span
                  className={`${step.tone === 'soft' ? 'text-tontine-orange/30' : 'text-white/25'} text-6xl font-black leading-none tracking-tighter md:text-7xl`}
                  aria-hidden="true"
                >
                  {step.n}
                </span>
                <span className={`${t.rule} my-5 block h-px w-full`} aria-hidden="true" />
                <h3 className="text-lg font-bold leading-snug">{step.title}</h3>
                <p className={`${t.text} mt-1.5 text-sm leading-relaxed`}>{step.text}</p>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Dernière section + pied de page : bande noire, arcs chromés animés en fond */}
      <div className="dark relative isolate overflow-hidden bg-black text-white">
        <ChromeArcs className="-z-10" />

        <section className="mx-auto max-w-5xl px-4 pb-28 pt-24 text-center md:pb-40 md:pt-32">
          <h2 className="text-3xl font-black tracking-tight md:text-5xl">Rangez le carnet papier</h2>
          <p className="mx-auto mt-4 max-w-2xl text-base font-medium text-white/85 md:text-lg">
            Chaque cotisation notée en un geste, des comptes toujours justes et la preuve de chaque versement,
            même sans réseau.
          </p>
          <div className="mt-8 flex justify-center">
            <InstallCTA variant="brand" />
          </div>
        </section>

        <footer className="border-t border-white/10">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm sm:flex-row">
            <div className="flex items-center gap-2 font-black">
              <Logo className="h-7 w-7" />
              Tontinier
            </div>
            <nav className="flex items-center gap-5 font-medium text-white/85">
              <Link href="/inscription" className="underline-offset-4 hover:text-white hover:underline">
                Créer un compte
              </Link>
              <Link href="/connexion" className="underline-offset-4 hover:text-white hover:underline">
                Se connecter
              </Link>
            </nav>
            <p className="text-white/55">© {new Date().getFullYear()} Tontinier</p>
          </div>
        </footer>
      </div>
    </main>
  );
}
