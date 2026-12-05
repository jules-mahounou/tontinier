'use client';

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CloudOff, Home, Loader2, Plus, RefreshCw, UserRound, Users, AlertTriangle, Check } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useSync } from '@/components/sync-provider';
import { AccessGate } from '@/components/access-gate';
import { ThemeToggle } from '@/components/theme';
import { Logo } from '@/components/logo';
import { Toaster } from '@/components/toast';
import { cn } from '@/lib/utils';

/** Tout l'intérieur de l'app : connexion exigée, PIN du jour, puis navigation. */
export function AppFrame({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace('/connexion');
  }, [loading, user, router]);

  return (
    <AccessGate fallback={<div className="min-h-[100dvh] bg-background" />}>
      <div className="min-h-[100dvh] bg-background pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <TopBar />
        <div className="mx-auto w-full max-w-2xl px-4">{children}</div>
        <BottomNav />
        <Toaster />
      </div>
    </AccessGate>
  );
}

function TopBar() {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--glass-line)] bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
        <Link href="/carnet" className="flex items-center gap-2 text-foreground">
          <Logo className="h-7 w-7" />
          <span className="text-base font-black tracking-tight">Tontinier</span>
        </Link>
        <div className="flex items-center gap-2">
          <SyncPill />
          <ThemeToggle className="h-9 w-9" />
        </div>
      </div>
    </header>
  );
}

/** État de la sauvegarde en ligne, toujours visible. Toucher : synchroniser maintenant. */
function SyncPill() {
  const { online, pending, syncing, error, canSync, syncNow } = useSync();

  let icon = <Check className="h-3.5 w-3.5" />;
  let label = 'À jour';
  let tone = 'text-muted-foreground';
  if (!online) {
    icon = <CloudOff className="h-3.5 w-3.5" />;
    label = pending ? `Hors ligne · ${pending}` : 'Hors ligne';
  } else if (syncing) {
    icon = <Loader2 className="h-3.5 w-3.5 animate-spin" />;
    label = 'Sauvegarde…';
  } else if (error) {
    icon = <AlertTriangle className="h-3.5 w-3.5" />;
    label = 'À réessayer';
    tone = 'text-destructive';
  } else if (pending) {
    icon = <RefreshCw className="h-3.5 w-3.5" />;
    label = `${pending} à sauvegarder`;
    tone = 'text-primary';
  }

  return (
    <button
      type="button"
      onClick={() => void syncNow()}
      disabled={!canSync || syncing}
      title={error ?? undefined}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--glass-line)] px-3 text-xs font-medium',
        tone
      )}
    >
      {icon}
      {label}
    </button>
  );
}

const TABS = [
  { href: '/carnet', label: 'Accueil', icon: Home, exact: true },
  { href: '/carnet/clients', label: 'Clients', icon: Users, exact: false },
  { href: '/carnet/profil', label: 'Profil', icon: UserRound, exact: false },
] as const;

function BottomNav() {
  const pathname = usePathname();
  const isActive = (href: string, exact: boolean) =>
    exact ? pathname === href : pathname === href || (pathname.startsWith(`${href}`) && href !== '/carnet');

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="glass mx-auto flex h-16 max-w-md items-center justify-around rounded-2xl px-2 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.4)]">
        {TABS.slice(0, 2).map((t) => (
          <Tab key={t.href} {...t} active={isActive(t.href, t.exact) && pathname !== '/carnet/clients/nouveau'} />
        ))}
        <Link
          href="/carnet/clients/nouveau"
          aria-label="Ajouter un client"
          className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground transition-transform active:scale-95"
        >
          <Plus className="h-6 w-6" />
        </Link>
        {TABS.slice(2).map((t) => (
          <Tab key={t.href} {...t} active={isActive(t.href, t.exact)} />
        ))}
      </div>
    </nav>
  );
}

function Tab({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof Home; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex w-16 flex-col items-center gap-0.5 text-[11px] font-medium transition-colors',
        active ? 'text-primary' : 'text-muted-foreground'
      )}
    >
      <Icon className="h-[22px] w-[22px]" />
      {label}
    </Link>
  );
}
