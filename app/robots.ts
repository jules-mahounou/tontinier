import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

/** Pages publiques indexables ; l'app elle-même (données privées) jamais. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/inscription', '/connexion'],
        disallow: ['/carnet', '/start', '/mot-de-passe-oublie', '/nouveau-mot-de-passe', '/recu', '/api/'],
      },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
