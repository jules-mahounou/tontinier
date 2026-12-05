/* Tontinier — service worker
 *
 * Rend l'app utilisable sans internet une fois installée :
 * - à l'installation, met en cache les pages de l'app et leurs fichiers JS/CSS ;
 * - pages : réseau d'abord (3 s max), sinon la version en cache ;
 * - fichiers /_next/static (noms versionnés, immuables) : cache d'abord ;
 * - images/icônes : cache, rafraîchi en arrière-plan.
 *
 * SÉCURITÉ : seules les ressources de l'app elle-même (même origine, GET) passent
 * par ce cache. Les appels Supabase (autre domaine, données des clients, jetons)
 * ne sont JAMAIS mis en cache ici : les données hors ligne vivent dans IndexedDB.
 */

const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const PREFIX = 'tontinier-';
const CACHE = `${PREFIX}${VERSION}`;

const APP_ROUTES = [
  '/', '/start', '/connexion', '/inscription',
  '/carnet', '/carnet/clients', '/carnet/clients/nouveau', '/carnet/client', '/carnet/client/modifier', '/carnet/profil',
];
const STATIC_ASSETS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/favicon.ico',
  '/favicon-32x32.png',
  '/apple-touch-icon.png',
  '/android-chrome-192x192.png',
  '/android-chrome-512x512.png',
  '/maskable-192x192.png',
  '/maskable-512x512.png',
  '/brand/logo-orange.png',
  '/brand/logo-white.png',
  '/brand/logo-tile.png',
];
const NAV_TIMEOUT_MS = 3000;

async function precache() {
  const cache = await caches.open(CACHE);
  const assets = new Set(STATIC_ASSETS);
  await Promise.all(
    APP_ROUTES.map(async (route) => {
      try {
        const res = await fetch(route, { cache: 'reload', credentials: 'same-origin' });
        if (!res.ok || res.redirected) return;
        const html = await res.clone().text();
        await cache.put(route, res);
        for (const m of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) assets.add(m[0]);
      } catch (_) {
        /* une page manquante ne doit pas bloquer l'installation */
      }
    })
  );
  await Promise.all([...assets].map((url) => cache.add(url).catch(() => undefined)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  // N'accepte d'ordre que d'une page de l'app elle-même
  if (event.origin && event.origin !== self.location.origin) return;
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); }
    );
  });
}

/** Ne met en cache qu'une réponse saine de notre propre origine. */
function cacheable(res) {
  return res && res.ok && res.type === 'basic' && !res.redirected;
}

async function handleNavigation(request) {
  const cache = await caches.open(CACHE);
  const url = new URL(request.url);
  const key = url.pathname.replace(/\/$/, '') || '/';
  const network = fetch(request).then(async (res) => {
    if (cacheable(res) && APP_ROUTES.includes(key)) await cache.put(key, res.clone());
    return res;
  });
  try {
    return await withTimeout(network, NAV_TIMEOUT_MS);
  } catch (_) {
    const cached = await cache.match(key);
    if (cached) {
      network.catch(() => undefined);
      return cached;
    }
    try {
      return await network;
    } catch (__) {
      return (await cache.match('/offline.html')) || Response.error();
    }
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (cacheable(res)) cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  const network = fetch(request)
    .then((res) => {
      if (cacheable(res)) cache.put(request, res.clone());
      return res;
    })
    .catch(() => undefined);
  return cached || (await network) || Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase et tout autre domaine : jamais en cache
  if (url.pathname.startsWith('/api/')) return;
  // Données RSC de navigation Next : réseau uniquement
  if (request.headers.get('RSC') === '1' || url.searchParams.has('_rsc')) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
  } else if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(staleWhileRevalidate(request));
  }
});
