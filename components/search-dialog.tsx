'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Search, UserPlus, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useClients, usePayments } from '@/lib/hooks';
import { useToday } from '@/components/access-gate';
import { clientStatus } from '@/lib/stats';
import { formatFCFA, normalize } from '@/lib/format';
import { closePanel, openNewClient, usePanel } from '@/components/app-actions';
import { Avatar, List, PayButton, Row, StateBadge } from '@/components/carnet-ui';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/**
 * Recherche d'un client depuis n'importe quel écran, puis « Payé » directement.
 * Sans recherche : les clients qui n'ont pas encore payé aujourd'hui.
 */
export function SearchDialog() {
  const panel = usePanel();
  const open = panel?.kind === 'search';
  return (
    <Dialog open={open} onOpenChange={(o) => !o && closePanel()}>
      <DialogContent
        className="sm:max-w-lg"
        onOpenAutoFocus={(e) => {
          // Clavier ouvert tout de suite sur le champ de recherche
          e.preventDefault();
          document.getElementById('tt-search-input')?.focus({ preventScroll: true });
        }}
      >
        {open && <SearchBody />}
      </DialogContent>
    </Dialog>
  );
}

function SearchBody() {
  const { user } = useAuth();
  const today = useToday();
  const clients = useClients(user?.id);
  const payments = usePayments(user?.id);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    if (!clients || !payments || !today) return [];
    const paidToday = new Set(payments.filter((p) => !p.deleted_at && p.paid_on === today).map((p) => p.client_id));
    const q = normalize(query);
    const digits = query.replace(/\D/g, '');
    return clients
      .filter((c) => !c.deleted_at)
      .filter((c) =>
        q
          ? normalize(c.full_name).includes(q) || (digits.length >= 2 && (c.phone ?? '').replace(/\D/g, '').includes(digits))
          : !paidToday.has(c.id)
      )
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'))
      .slice(0, 40)
      .map((c) => ({ s: clientStatus(c, payments, today), paidToday: paidToday.has(c.id) }));
  }, [clients, payments, today, query]);

  return (
    <>
      <DialogHeader>
        <DialogTitle>Rechercher</DialogTitle>
        <DialogDescription>Trouvez le client, puis touchez « Payé ».</DialogDescription>
        <div className="relative pt-3">
          <Search className="pointer-events-none absolute left-4 top-[calc(50%+6px)] h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={inputRef}
            id="tt-search-input"
            type="search"
            inputMode="search"
            enterKeyHint="search"
            placeholder="Nom ou téléphone"
            aria-label="Nom ou téléphone du client"
            maxLength={80}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="glass-input h-14 pl-12 pr-12"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Effacer"
              className="absolute right-2 top-[calc(50%+6px)] flex h-10 w-10 -translate-y-1/2 items-center justify-center text-muted-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </DialogHeader>

      {!query && results.length > 0 && (
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Pas encore payé aujourd’hui</p>
      )}

      {results.length > 0 ? (
        <List>
          {results.map(({ s, paidToday }) => (
            <Row key={s.client.id}>
              <Link href={`/carnet/client?id=${s.client.id}`} onClick={closePanel} className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar name={s.client.full_name} />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground">{s.client.full_name}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>Mise {formatFCFA(s.client.daily_amount)}</span>
                    {s.state !== 'a_jour' && <StateBadge state={s.state} lateDays={s.lateDays} />}
                  </div>
                </div>
              </Link>
              <PayButton client={s.client} paidToday={paidToday} />
            </Row>
          ))}
        </List>
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {query ? 'Aucun client ne correspond.' : 'Tout le monde a payé aujourd’hui.'}
        </p>
      )}

      {query.trim().length >= 2 && (
        <button type="button" onClick={() => openNewClient(query.trim())} className="btn-soft mb-2">
          <UserPlus className="h-5 w-5" /> Nouveau client « {query.trim().slice(0, 30)} »
        </button>
      )}
    </>
  );
}
