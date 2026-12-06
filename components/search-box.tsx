'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Search, UserPlus, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useClients, usePayments } from '@/lib/hooks';
import { useToday } from '@/components/access-gate';
import { clientStatus } from '@/lib/stats';
import { formatFCFA, normalize } from '@/lib/format';
import { openNewClient, FOCUS_SEARCH_EVENT } from '@/components/app-actions';
import { Avatar, PayButton, StateBadge } from '@/components/carnet-ui';
import { cn } from '@/lib/utils';

/**
 * Recherche dans la pilule orange de l'en-tête : on tape, une liste s'ouvre juste
 * en dessous (collée au champ). « Payé » directement depuis la liste.
 * Sans texte : les clients qui n'ont pas encore payé aujourd'hui.
 */
export function SearchBox() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  const close = () => {
    setOpen(false);
    inputRef.current?.blur();
  };

  // Fermer en changeant de page
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
    setQuery('');
  }

  // Ctrl/⌘ + K et les boutons « Rechercher » ailleurs dans l'app : focus sur le champ
  useEffect(() => {
    const focus = () => {
      inputRef.current?.focus();
      setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        focus();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener(FOCUS_SEARCH_EVENT, focus);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(FOCUS_SEARCH_EVENT, focus);
    };
  }, []);

  // Clic en dehors : fermer
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  return (
    <div ref={boxRef} className="relative mx-auto min-w-0 flex-1 sm:max-w-sm md:mx-0 md:max-w-md">
      <label
        className={cn(
          'relative flex h-11 items-center gap-2 overflow-hidden bg-primary px-4 text-primary-foreground transition-[border-radius]',
          open ? 'rounded-[22px] md:rounded-b-md' : 'rounded-full'
        )}
      >
        <Search className="h-4 w-4 shrink-0 opacity-90" />
        <input
          ref={inputRef}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder="Rechercher un client"
          aria-label="Rechercher un client par nom ou téléphone"
          role="combobox"
          aria-expanded={open}
          aria-controls="tt-search-results"
          maxLength={80}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') close();
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-[15px] font-medium text-white outline-none placeholder:text-white/90"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Effacer"
            className="-mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/90"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <kbd className="hidden shrink-0 rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold lg:inline">Ctrl K</kbd>
        )}
        {!open && (
          <>
            <span aria-hidden className="beam" />
            <span aria-hidden className="beam beam-top" />
          </>
        )}
      </label>

      {open && (
        <>
          {/* Téléphone : voile léger derrière la liste */}
          <div aria-hidden className="fixed inset-0 top-[calc(env(safe-area-inset-top)+0.75rem+4rem)] z-[-1] bg-black/25 md:hidden" onPointerDown={() => setOpen(false)} />
          <Results id="tt-search-results" query={query} onPick={close} />
        </>
      )}
    </div>
  );
}

function Results({ id, query, onPick }: { id: string; query: string; onPick: () => void }) {
  const { user } = useAuth();
  const today = useToday();
  const clients = useClients(user?.id);
  const payments = usePayments(user?.id);

  const results = useMemo(() => {
    if (!clients || !payments || !today) return [];
    const paidToday = new Set(payments.filter((p) => !p.deleted_at && p.paid_on === today).map((p) => p.client_id));
    const q = normalize(query);
    const digits = query.replace(/\D/g, '');
    return clients
      .filter((c) => !c.deleted_at)
      .filter((c) =>
        q ? normalize(c.full_name).includes(q) || (digits.length >= 2 && (c.phone ?? '').replace(/\D/g, '').includes(digits)) : !paidToday.has(c.id)
      )
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'))
      .map((c) => ({ s: clientStatus(c, payments, today), paidToday: paidToday.has(c.id) }));
  }, [clients, payments, today, query]);
  const LIMIT = 8;
  const shown = results.slice(0, LIMIT);

  const name = query.trim();

  return (
    <div
      id={id}
      role="listbox"
      className={cn(
        // Téléphone : toute la largeur sous l'en-tête ; tablette/ordinateur : collée sous le champ
        'fixed inset-x-3 top-[calc(env(safe-area-inset-top)+0.75rem+4rem)] z-50 overflow-hidden rounded-[22px] bg-background shadow-[0_24px_60px_-20px_rgb(0_0_0/0.45)] ring-1 ring-black/5 dark:ring-white/10',
        'md:absolute md:inset-x-auto md:left-0 md:top-full md:mt-[3px] md:w-[max(100%,26rem)] md:rounded-t-md'
      )}
    >
      <div className="max-h-[min(60vh,28rem)] overflow-y-auto overscroll-contain p-2">
        {!query && results.length > 0 && (
          <p className="px-2 pb-1.5 pt-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Pas encore payé aujourd’hui</p>
        )}
        {results.length > 0 ? (
          <ul className="stack">
            {shown.map(({ s, paidToday }) => (
              <li key={s.client.id} className="tile flex items-center gap-3 px-3 py-2.5">
                <Link href={`/carnet/client?id=${s.client.id}`} onClick={onPick} className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={s.client.full_name} className="h-9 w-9 text-xs" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{s.client.full_name}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <span>Mise {formatFCFA(s.client.daily_amount)}</span>
                      {s.state !== 'a_jour' && <StateBadge state={s.state} lateDays={s.lateDays} />}
                    </div>
                  </div>
                </Link>
                <PayButton client={s.client} paidToday={paidToday} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
            {query ? 'Aucun client ne correspond.' : clients?.length ? 'Tout le monde a payé aujourd’hui.' : 'Aucun client pour l’instant.'}
          </p>
        )}
        {results.length > LIMIT && (
          <Link
            href={query ? `/carnet/clients?q=${encodeURIComponent(query.slice(0, 80))}` : '/carnet/clients'}
            onClick={onPick}
            className="mt-2 block rounded-xl py-2.5 text-center text-sm font-semibold text-primary"
          >
            Voir les {results.length} résultats
          </Link>
        )}
        {name.length >= 2 && (
          <button
            type="button"
            onClick={() => {
              onPick();
              openNewClient(name);
            }}
            className="btn-soft mt-2 h-11 text-sm"
          >
            <UserPlus className="h-4 w-4" /> Nouveau client « {name.slice(0, 30)} »
          </button>
        )}
      </div>
    </div>
  );
}
