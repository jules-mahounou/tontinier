import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    { url: SITE.url, lastModified, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE.url}/inscription`, lastModified, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE.url}/connexion`, lastModified, changeFrequency: 'yearly', priority: 0.5 },
  ];
}
