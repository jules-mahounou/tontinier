'use client';

import { useState } from 'react';
import { Search, X } from 'lucide-react';
import { normalize, plural } from '@/lib/format';

/**
 * Outils communs à toutes les listes : recherche locale et affichage progressif.
 * Une liste n'affiche jamais tout d'un coup : `step` lignes, puis « Voir plus ».
 */

export const LIST_STEP = 25;

/** Affichage progressif. `reset` : remettre à zéro quand la recherche ou le filtre change. */
export function usePaged<T>(items: T[], step = LIST_STEP, reset: unknown = null) {
  const [state, setState] = useState({ limit: step, key: reset });
  // Nouvelle recherche / nouveau filtre : on repart des premières lignes
  const limit = state.key === reset ? state.limit : step;
  if (state.key !== reset) setState({ limit: step, key: reset });
  return {
    visible: items.slice(0, limit),
    remaining: Math.max(0, items.length - limit),
    more: () => setState({ limit: limit + step, key: reset }),
  };
}

export function LoadMore({ remaining, onMore, unit = 'ligne' }: { remaining: number; onMore: () => void; unit?: string }) {
  if (remaining <= 0) return null;
  return (
    <button type="button" onClick={onMore} className="btn-soft mt-3 h-11 text-sm">
      Voir plus · {plural(remaining, `${unit} restante`, `${unit}s restantes`)}
    </button>
  );
}

/** Filtre texte (sans accents ni majuscules). */
export function matches(query: string, ...fields: (string | null | undefined)[]): boolean {
  const q = normalize(query);
  if (!q) return true;
  const digits = query.replace(/\D/g, '');
  return fields.some((f) => {
    if (!f) return false;
    if (normalize(f).includes(q)) return true;
    return digits.length >= 2 && f.replace(/\D/g, '').includes(digits);
  });
}

export function ListSearch({ value, onChange, placeholder = 'Rechercher dans la liste' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        maxLength={80}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="glass-input h-11 pl-11 pr-11 text-sm"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Effacer la recherche"
          className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center text-muted-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
