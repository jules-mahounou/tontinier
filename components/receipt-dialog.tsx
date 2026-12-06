'use client';

import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, CloudOff, Copy, ExternalLink, Loader2, RefreshCw, Share2 } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { db } from '@/lib/local-db';
import { ensureReceiptLink, receiptUrl, renewReceiptLink } from '@/lib/receipts';
import { formatDayLong, formatFCFA } from '@/lib/format';
import { isUuid } from '@/lib/validation';
import { closePanel, usePanel } from '@/components/app-actions';
import { useSync } from '@/components/sync-provider';
import { QrCode } from '@/components/qr-code';
import { toast } from '@/components/toast';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/**
 * Le QR du reçu : le client le scanne et voit sa carte et son versement,
 * sans compte. Fenêtre sur ordinateur, feuille du bas sur téléphone.
 */
export function ReceiptDialog() {
  const panel = usePanel();
  const open = panel?.kind === 'receipt';
  const clientId = open && isUuid(panel.clientId) ? panel.clientId : null;
  const paymentId = open && panel.paymentId && isUuid(panel.paymentId) ? panel.paymentId : null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && closePanel()}>
      <DialogContent className="sm:max-w-md">
        {clientId && <ReceiptBody key={`${clientId}:${paymentId}`} clientId={clientId} paymentId={paymentId} />}
      </DialogContent>
    </Dialog>
  );
}

function ReceiptBody({ clientId, paymentId }: { clientId: string; paymentId: string | null }) {
  const { user } = useAuth();
  const { online, canSync, syncNow } = useSync();
  const [copied, setCopied] = useState(false);
  const [renewing, setRenewing] = useState(false);

  const client = useLiveQuery(() => db.clients.get(clientId), [clientId]);
  const payment = useLiveQuery(async () => (paymentId ? ((await db.payments.get(paymentId)) ?? null) : null), [paymentId]);
  const link = useLiveQuery(
    async () =>
      (await db.receipt_links.where('client_id').equals(clientId).toArray())
        .filter((l) => l.collector_id === user?.id && !l.revoked_at && !l.deleted_at)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null,
    [clientId, user?.id]
  );

  // Crée le lien au besoin puis l'envoie tout de suite pour qu'il marche au scan
  useEffect(() => {
    if (!user) return;
    let alive = true;
    ensureReceiptLink(user.id, clientId)
      .then((l) => {
        if (alive && l.synced === 0) void syncNow();
      })
      .catch(() => {
        if (alive) toast('Impossible de préparer le reçu.', { tone: 'error' });
      });
    return () => {
      alive = false;
    };
  }, [user, clientId, syncNow]);

  const url = link ? receiptUrl(link.token, payment && !payment.deleted_at ? payment.id : null) : null;
  const pendingUpload = link?.synced === 0;

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Copie impossible sur cet appareil.', { tone: 'error' });
    }
  };

  const share = async () => {
    if (!url || !client) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Votre reçu de tontine', text: `Reçu de ${client.full_name}`, url });
      } catch {
        /* partage annulé */
      }
    } else void copy();
  };

  const renew = async () => {
    if (!user || renewing) return;
    setRenewing(true);
    try {
      await renewReceiptLink(user.id, clientId);
      void syncNow();
      toast('Nouveau QR créé. L’ancien ne marche plus.');
    } catch {
      toast('Impossible de changer le QR.', { tone: 'error' });
    } finally {
      setRenewing(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Reçu de {client?.full_name ?? '…'}</DialogTitle>
        <DialogDescription>Le client scanne ce code pour voir son reçu et sa carte.</DialogDescription>
      </DialogHeader>

      <div className="flex flex-col items-center px-5 pb-5 sm:px-6">
        {payment && !payment.deleted_at && (
          <p className="mb-4 text-center text-sm text-muted-foreground">
            Versement de <b className="text-foreground">{formatFCFA(payment.amount)}</b> · {formatDayLong(payment.paid_on)}
          </p>
        )}

        <div className="w-full max-w-[17rem]">
          {url ? (
            <QrCode value={url} label={`QR du reçu de ${client?.full_name ?? 'ce client'}`} className="w-full" />
          ) : (
            <div className="skeleton aspect-square w-full rounded-2xl" />
          )}
        </div>

        <p className="mt-3 flex min-h-5 items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
          {pendingUpload ? (
            online && canSync ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Mise en ligne du reçu…
              </>
            ) : (
              <>
                <CloudOff className="h-3.5 w-3.5" /> Hors ligne : le code marchera dès le retour du réseau
              </>
            )
          ) : link ? (
            <>
              <Check className="h-3.5 w-3.5 text-primary" /> Prêt à scanner
            </>
          ) : null}
        </p>

        <div className="row mt-5 w-full">
          <button type="button" onClick={share} disabled={!url} className="btn-primary text-sm">
            <Share2 className="h-4 w-4" /> Partager
          </button>
          <button type="button" onClick={copy} disabled={!url} className="btn-soft text-sm">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? 'Copié' : 'Copier'}
          </button>
        </div>

        <div className="mt-4 flex w-full items-center justify-between text-xs">
          {url ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary">
              Voir le reçu <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : (
            <span />
          )}
          <button type="button" onClick={renew} disabled={renewing || !link} className="inline-flex items-center gap-1 text-muted-foreground disabled:opacity-50">
            <RefreshCw className={renewing ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} /> Changer le QR
          </button>
        </div>
      </div>
    </>
  );
}
