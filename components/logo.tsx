import { cn } from '@/lib/utils';

/**
 * Logo en tuile orange (icône de l'app). Image locale, mise en cache par le
 * service worker : s'affiche aussi hors ligne.
 */
export function Logo({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/logo-tile.png" alt="" width={512} height={512} className={cn('h-10 w-10', className)} />
  );
}

/** Dessin seul (orange ou blanc), sans tuile. */
export function LogoMark({ tone = 'orange', className }: { tone?: 'orange' | 'white'; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={tone === 'white' ? '/brand/logo-white.png' : '/brand/logo-orange.png'}
      alt=""
      className={cn('h-10 w-auto', className)}
    />
  );
}
