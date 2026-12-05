import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: SITE.title,
    short_name: SITE.name,
    description: SITE.description,
    lang: 'fr',
    dir: 'ltr',
    start_url: '/start',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'portrait',
    background_color: '#000000',
    theme_color: SITE.themeColor,
    prefer_related_applications: false,
    categories: ['finance', 'business', 'productivity'],
    icons: [
      { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/maskable-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      {
        name: 'Ouvrir le carnet',
        short_name: 'Carnet',
        url: '/carnet',
        icons: [{ src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}
