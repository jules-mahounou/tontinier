import Link from 'next/link';
import { cn } from '@/lib/utils';
import { ChromeArcs } from '@/components/chrome-arcs';
import { ThemeToggle } from '@/components/theme';
import { Logo } from '@/components/logo';

interface GlassScreenProps {
  children: React.ReactNode;
  panelClassName?: string;
}

/**
 * Écran plein : arcs chromés animés en fond, panneau en verre au centre.
 * Mobile : panneau sur toute la largeur ; ordinateur : panneau centré arrondi.
 */
export function GlassScreen({ children, panelClassName }: GlassScreenProps) {
  return (
    <div className="relative isolate flex min-h-[100dvh] flex-col overflow-hidden bg-background">
      <ChromeArcs className="-z-10" />

      <div className="flex items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <Link href="/" aria-label="Accueil Tontinier" className="flex items-center gap-2 text-foreground">
          <Logo className="h-8 w-8" />
          <span className="text-base font-black tracking-tight">Tontinier</span>
        </Link>
        <ThemeToggle />
      </div>

      <div className="flex flex-1 items-center justify-center py-10 sm:px-4">
        <div
          className={cn(
            'glass w-full border-x-0 px-6 py-8 sm:max-w-md sm:rounded-[2rem] sm:border-x sm:p-9',
            'shadow-[0_30px_80px_-30px_rgb(0_0_0/0.35)]',
            panelClassName
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
