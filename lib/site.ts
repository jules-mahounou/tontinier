/** Infos publiques de l'app : métadonnées, manifest, sitemap, image de partage. */

function resolveSiteUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return 'http://localhost:3000';
}

export const SITE = {
  name: 'Tontinier',
  title: 'Tontinier — Le carnet digital des collecteurs de tontine',
  tagline: 'Le carnet digital du collecteur',
  description:
    'Enregistrez les cotisations de vos clients en un geste. Tontinier vous montre qui a payé, qui est en retard et combien vous avez encaissé, même sans internet.',
  url: resolveSiteUrl(),
  locale: 'fr_BJ',
  /** Couleur du logo */
  themeColor: '#F15A24',
  timeZone: 'Africa/Porto-Novo',
  keywords: [
    'tontine',
    'tontinier',
    'collecteur de tontine',
    'carnet de tontine',
    'épargne journalière',
    'cotisation',
    'collecte journalière',
    'gestion tontine',
    'application tontine',
    'Bénin',
    'Cotonou',
    'Porto-Novo',
    'application hors ligne',
  ],
} as const;
