/** Infos publiques de l'app, partagées par les métadonnées et le manifest. */

function resolveSiteUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return 'http://localhost:3000';
}

export const SITE = {
  name: 'Tontinier',
  title: 'Tontinier — Le carnet digital du collecteur',
  description:
    'Enregistrez les cotisations de vos clients, voyez qui a payé, qui est en retard et ce que vous avez encaissé. Fonctionne même sans internet.',
  url: resolveSiteUrl(),
  locale: 'fr_BJ',
  /** Couleur de l'icône */
  themeColor: '#F15A24',
  timeZone: 'Africa/Porto-Novo',
} as const;
