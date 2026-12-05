import type { MetadataRoute } from 'next';

/** App privée (données financières) : aucun moteur de recherche. */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', disallow: '/' }] };
}
