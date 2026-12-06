/** @type {import('next').NextConfig} */

const isDev = process.env.NODE_ENV === 'development';

// Seul domaine extérieur autorisé : le projet Supabase (API + temps réel).
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseOrigin = supabaseUrl ? new URL(supabaseUrl).origin : '';
const supabaseWs = supabaseOrigin.replace(/^https:/, 'wss:');

/**
 * Content-Security-Policy : rien ne se charge ni ne s'exécute en dehors de
 * l'app elle-même et de Supabase. Pas d'iframe, pas de plugin, pas de
 * formulaire vers un autre site.
 */
const csp = [
  "default-src 'self'",
  // Next injecte de petits scripts en ligne pour l'hydratation : sans nonce
  // (incompatible avec les pages statiques mises en cache hors ligne), il faut
  // 'unsafe-inline'. L'intégrité des fichiers JS est vérifiée par SRI (plus bas).
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  `connect-src 'self' ${supabaseOrigin} ${supabaseWs}`.trim(),
  "worker-src 'self'",
  "manifest-src 'self'",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "frame-src 'none'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  // HTTPS obligatoire pendant 2 ans, sous-domaines compris
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  // Caméra autorisée pour l'app seule (scan du QR client, plus tard) ; le reste coupé
  {
    key: 'Permissions-Policy',
    value:
      'camera=(self), microphone=(), geolocation=(), payment=(), usb=(), serial=()',
  },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
  { key: 'X-DNS-Prefetch-Control', value: 'off' },
];

// Pages de l'app (données privées) : jamais indexées ni archivées
const PRIVATE_ROUTES = ['/carnet/:path*', '/start', '/mot-de-passe-oublie', '/nouveau-mot-de-passe', '/recu'];

const nextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  productionBrowserSourceMaps: false,
  env: {
    // Change à chaque déploiement : versionne le cache du service worker.
    NEXT_PUBLIC_BUILD_ID: (process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now())).slice(0, 12),
    NEXT_PUBLIC_APP_VERSION: require('./package.json').version,
  },
  images: { unoptimized: true },
  experimental: {
    // Empreinte SHA-256 sur chaque fichier JS : un fichier modifié en route est refusé.
    sri: { algorithm: 'sha256' },
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      ...PRIVATE_ROUTES.map((source) => ({
        source,
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }],
      })),
      {
        // Le service worker ne doit jamais être mis en cache par le navigateur/CDN
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
