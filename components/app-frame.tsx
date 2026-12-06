'use client';

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarDays, CloudOff, Home, Loader2, Plus, RefreshCw, Search, UserRound, Users, Check, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useSync } from '@/components/sync-provider';
import { AccessGate } from '@/components/access-gate';
import { LogoMark } from '@/components/logo';
import { Toaster } from '@/components/toast';
import { openNewClient, openSearch } from '@/components/app-actions';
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
      {/*
        Téléphone : bande orange en haut, contenu arrondi par-dessus, barre du bas.
        Tablette / ordinateur (comme MoMoLy) : barre latérale sur l'orange, panneau de contenu arrondi à gauche.
      */}
      <div className="min-h-[100dvh] bg-primary md:flex md:h-[100dvh] md:overflow-hidden">
        <Sidebar />
        {/* Bande orange fixe (téléphone) ; elle dépasse sous l'en-tête pour former ses coins arrondis */}
        <div aria-hidden className="fixed inset-x-0 top-0 z-30 h-[calc(env(safe-area-inset-top)+0.75rem+28px)] bg-primary md:hidden" />
        <div className="relative min-h-[100dvh] pt-[calc(env(safe-area-inset-top)+0.75rem)] md:min-h-0 md:min-w-0 md:flex-1 md:py-3 md:pt-3">
          <div className="min-h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)] bg-background pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:h-full md:min-h-0 md:overflow-y-auto md:overscroll-contain md:rounded-l-[28px] md:pb-12">
            <TopBar />
            <div className="mx-auto w-full max-w-2xl px-4 md:max-w-none md:px-6 lg:px-8 2xl:max-w-[88rem]">{children}</div>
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
  // Ctrl/⌘ + K : ouvrir la recherche (ordinateur)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <header className="sticky top-[calc(env(safe-area-inset-top)+0.75rem)] z-40 rounded-t-[28px] bg-background md:top-0 md:rounded-none md:bg-background/85 md:backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-2xl items-center gap-3 px-4 md:h-[72px] md:max-w-none md:px-6 lg:px-8 2xl:max-w-[88rem]">
        <Link href="/carnet" aria-label="Accueil" className="shrink-0 md:hidden">
          <LogoMark className="h-10" />
        </Link>
        <button
          type="button"
          onClick={openSearch}
          className="relative mx-auto flex h-11 min-w-0 flex-1 items-center justify-center gap-2 overflow-hidden rounded-full bg-primary px-4 text-primary-foreground transition-transform active:scale-[0.98] sm:max-w-sm md:mx-0 md:max-w-md md:justify-start"
        >
          <Search className="h-4 w-4 shrink-0 opacity-90" />
          <span className="truncate text-[15px] font-medium">Rechercher un client</span>
          <span aria-hidden className="beam" />
          <span aria-hidden className="beam beam-top" />
          <kbd className="ml-auto hidden rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold lg:inline">Ctrl K</kbd>
        </button>
        <div className="hidden flex-1 md:block" />
        <button
          type="button"
          onClick={() => openNewClient()}
          className="hidden h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold text-foreground md:inline-flex"
          style={{ background: 'var(--field)' }}
        >
          <Plus className="h-4 w-4" /> Nouveau client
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
    <nav aria-label="Navigation" className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-6 pb-[max(1rem,env(safe-area-inset-bottom))] md:hidden">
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

/* ── Barre latérale (tablette : icônes ; ordinateur : icônes + libellés) ── */

const SIDE_ITEMS = [
  { href: '/carnet', label: 'Accueil', icon: Home, match: (p: string) => p === '/carnet' },
  { href: '/carnet/clients', label: 'Clients', icon: Users, match: (p: string) => p.startsWith('/carnet/client') },
  { href: '/carnet/historique', label: 'Historique', icon: CalendarDays, match: (p: string) => p.startsWith('/carnet/historique') },
  { href: '/carnet/profil', label: 'Profil', icon: UserRound, match: (p: string) => p.startsWith('/carnet/profil') },
] as const;

function Sidebar() {
  const pathname = usePathname();
  const { profile, user } = useAuth();
  const { online, pending, syncing, error, canSync, syncNow } = useSync();

  const sync = !online
    ? { icon: CloudOff, label: pending ? `Hors ligne · ${pending}` : 'Hors ligne' }
    : syncing
      ? { icon: Loader2, label: 'Sauvegarde…' }
      : error
        ? { icon: AlertTriangle, label: 'À réessayer' }
        : pending
          ? { icon: RefreshCw, label: `${pending} à sauvegarder` }
          : { icon: Check, label: 'Tout est sauvegardé' };
  const SyncIcon = sync.icon;

  return (
    <aside className="hidden w-[84px] shrink-0 flex-col items-center gap-1 px-3 py-5 text-white md:flex lg:w-60 lg:items-stretch lg:px-4">
      <Link href="/carnet" className="mb-6 flex items-center gap-2.5 lg:px-2" aria-label="Tontinier, accueil">
        <LogoMark tone="white" className="h-10" />
        <span className="hidden text-xl font-black tracking-tight lg:inline">Tontinier</span>
      </Link>

      <nav className="flex w-full flex-1 flex-col gap-1" aria-label="Navigation principale">
        {SIDE_ITEMS.map((it) => {
          const on = it.match(pathname);
          const Icon = it.icon;
          return (
            <Link
              key={it.href}
              href={it.href}
              title={it.label}
              aria-current={on ? 'page' : undefined}
              className={cn(
                'flex h-11 items-center justify-center gap-3 rounded-xl text-sm font-medium transition-colors lg:justify-start lg:px-3',
                on ? 'bg-white text-primary' : 'text-white/80 hover:bg-white/15 hover:text-white'
              )}
            >
              <Icon className="h-5 w-5 shrink-0" strokeWidth={on ? 2.4 : 2} />
              <span className="hidden lg:inline">{it.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => openNewClient()}
          title="Nouveau client"
          className="mt-3 flex h-11 items-center justify-center gap-2 rounded-xl bg-white/15 text-sm font-semibold text-white transition-colors hover:bg-white/25 lg:justify-start lg:px-3"
        >
          <Plus className="h-5 w-5 shrink-0" />
          <span className="hidden lg:inline">Nouveau client</span>
        </button>
      </nav>

      <button
        type="button"
        onClick={() => void syncNow()}
        disabled={!canSync || syncing}
        title={error ?? sync.label}
        className="flex w-full items-center justify-center gap-2 rounded-xl px-2 py-2 text-xs font-medium text-white/80 hover:bg-white/10 lg:justify-start lg:px-3"
      >
        <SyncIcon className={cn('h-4 w-4 shrink-0', syncing && 'animate-spin')} />
        <span className="hidden truncate lg:inline">{sync.label}</span>
      </button>
      <Link href="/carnet/profil" className="mt-1 flex w-full items-center justify-center gap-3 rounded-xl bg-white/15 p-2 lg:justify-start lg:px-3 lg:py-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-primary">
          {initials(profile?.full_name || user?.email || '')}
        </span>
        <span className="hidden min-w-0 lg:block">
          <span className="block truncate text-sm font-semibold">{profile?.full_name || 'Mon profil'}</span>
          <span className="block truncate text-[11px] text-white/65">{user?.email}</span>
        </span>
      </Link>
    </aside>
  );
}
