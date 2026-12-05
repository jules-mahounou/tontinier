'use client';

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarDays, Home, Search, Users } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useSync } from '@/components/sync-provider';
import { AccessGate } from '@/components/access-gate';
import { LogoMark } from '@/components/logo';
import { Toaster } from '@/components/toast';
import { openSearch } from '@/components/app-actions';
import { SearchDialog } from '@/components/search-dialog';
import { NewClientDialog } from '@/components/new-client-dialog';
import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Tout l'intérieur de l'app : connexion exigée, PIN du jour, puis la coque. */
export function AppFrame({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace('/connexion');
  }, [loading, user, router]);

  return (
    <AccessGate fallback={<div className="min-h-[100dvh] bg-primary" />}>
      <div className="min-h-[100dvh] bg-primary">
        {/* Bande orange fixe ; elle dépasse sous l'en-tête pour former ses coins arrondis */}
        <div aria-hidden className="fixed inset-x-0 top-0 z-30 h-[calc(env(safe-area-inset-top)+0.75rem+28px)] bg-primary" />
        <div className="relative min-h-[100dvh] pt-[calc(env(safe-area-inset-top)+0.75rem)]">
          <div className="min-h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)] bg-background pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:mx-3 sm:rounded-t-[28px]">
            <TopBar />
            <div className="mx-auto w-full max-w-2xl px-4">{children}</div>
          </div>
        </div>
        <BottomNav />
        <SearchDialog />
        <NewClientDialog />
        <Toaster />
      </div>
    </AccessGate>
  );
}

/* ── En-tête : logo · recherche · profil ── */

function TopBar() {
  return (
    <header className="sticky top-[calc(env(safe-area-inset-top)+0.75rem)] z-40 rounded-t-[28px] bg-background">
      <div className="mx-auto flex h-16 max-w-2xl items-center gap-3 px-4">
        <Link href="/carnet" aria-label="Accueil" className="shrink-0">
          <LogoMark className="h-10" />
        </Link>
        <button
          type="button"
          onClick={openSearch}
          className="relative mx-auto flex h-11 min-w-0 flex-1 items-center justify-center gap-2 overflow-hidden rounded-full bg-primary px-4 text-primary-foreground transition-transform active:scale-[0.98] sm:max-w-sm"
        >
          <Search className="h-4 w-4 shrink-0 opacity-90" />
          <span className="truncate text-[15px] font-medium">Rechercher un client</span>
          <span aria-hidden className="beam" />
          <span aria-hidden className="beam beam-top" />
        </button>
        <ProfileButton />
      </div>
    </header>
  );
}

/** Rond orange aux initiales ; une pastille signale la sauvegarde en attente ou le hors-ligne. */
function ProfileButton() {
  const { profile, user } = useAuth();
  const { online, pending, error } = useSync();
  const name = profile?.full_name || user?.email || '';
  const badge = error ? '!' : !online ? '' : pending > 0 ? (pending > 9 ? '9+' : String(pending)) : null;
  const label = error
    ? 'Profil — sauvegarde à réessayer'
    : !online
      ? 'Profil — hors ligne'
      : pending
        ? `Profil — ${pending} modification(s) à sauvegarder`
        : 'Profil';

  return (
    <Link
      href="/carnet/profil"
      aria-label={label}
      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground"
    >
      {initials(name)}
      {badge !== null && (
        <span
          className={cn(
            'absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold ring-2 ring-background',
            error ? 'bg-destructive text-destructive-foreground' : !online ? 'bg-foreground' : 'bg-foreground text-background'
          )}
        >
          {badge}
        </span>
      )}
    </Link>
  );
}

/* ── Barre du bas : pilule, 3 onglets, bosse orange sous l'onglet actif ── */

const TABS = [
  { href: '/carnet', label: 'Accueil', icon: Home },
  { href: '/carnet/clients', label: 'Clients', icon: Users },
  { href: '/carnet/historique', label: 'Historique', icon: CalendarDays },
] as const;

function activeIndex(pathname: string): number {
  if (pathname.startsWith('/carnet/historique')) return 2;
  if (pathname.startsWith('/carnet/client')) return 1;
  if (pathname === '/carnet') return 0;
  return -1;
}

function BottomNav() {
  const pathname = usePathname();
  const active = activeIndex(pathname);

  return (
    <nav aria-label="Navigation" className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="relative grid h-[60px] w-full max-w-[17rem] grid-cols-3 overflow-hidden rounded-full bg-neutral-950 shadow-[0_18px_40px_-14px_rgb(0_0_0/0.55)] dark:bg-neutral-900">
        {TABS.map((t, i) => {
          const Icon = t.icon;
          const on = i === active;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-label={t.label}
              aria-current={on ? 'page' : undefined}
              className={cn('flex items-center justify-center transition-colors', on ? 'text-primary' : 'text-white/55 hover:text-white/80')}
            >
              <Icon className="h-[22px] w-[22px]" strokeWidth={on ? 2.4 : 2} fill={on ? 'currentColor' : 'none'} fillOpacity={on ? 0.22 : 0} />
            </Link>
          );
        })}
        {/* Bosse : glisse sous l'onglet actif */}
        <svg
          aria-hidden
          viewBox="0 0 48 12"
          className="pointer-events-none absolute bottom-0 h-3 w-12 text-primary transition-[left,opacity] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]"
          style={{ left: `calc(${(Math.max(active, 0) + 0.5) * (100 / 3)}% - 24px)`, opacity: active < 0 ? 0 : 1 }}
        >
          <path d="M0 12 C 12 12, 15 0, 24 0 C 33 0, 36 12, 48 12 Z" fill="currentColor" />
        </svg>
      </div>
    </nav>
  );
}
