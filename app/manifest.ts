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
    start_url: '/carnet',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: SITE.themeColor,
    theme_color: SITE.themeColor,
    prefer_related_applications: false,
    categories: ['finance', 'business', 'productivity'],
    icons: [
      { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/maskable-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
