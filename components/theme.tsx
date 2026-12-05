'use client';

import { useSyncExternalStore } from 'react';
import { ThemeProvider as NextThemesProvider, useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Clair ou sombre (noir pur). Par défaut : comme le téléphone. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </NextThemesProvider>
  );
}

const noop = () => () => {};

/** Petit bouton rond en verre : bascule clair / sombre. */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const dark = mounted && resolvedTheme === 'dark';

  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Passer en mode clair' : 'Passer en mode sombre'}
      className={cn(
        'glass inline-flex h-10 w-10 items-center justify-center rounded-full text-foreground transition-transform active:scale-95',
        className
      )}
    >
      {mounted ? dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" /> : null}
    </button>
  );
}
