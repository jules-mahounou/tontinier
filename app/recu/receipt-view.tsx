'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { Clock, Download, Loader2, MapPin, Phone, Printer, RefreshCw, Share2, Smartphone } from 'lucide-react';
import { publicSupabase } from '@/lib/supabase/public';
import { parseReceipt, type ReceiptData } from '@/lib/receipt-data';
import { TOKEN_RE } from '@/lib/receipts';
import { clientStatus, cycleCard, type ClientStatus } from '@/lib/stats';
import { addDays } from '@/lib/dates';
import { formatDayLong, formatDayShort, formatFCFA, plural } from '@/lib/format';
import { isUuid } from '@/lib/validation';
import { CycleGrid } from '@/components/cycle-card';
import { LogoMark } from '@/components/logo';
import { cn } from '@/lib/utils';

type Load = { state: 'loading' } | { state: 'error' } | { state: 'missing' } | { state: 'unavailable' } | { state: 'ok'; data: ReceiptData };

/** Page publique du reçu : ouverte par le client en scannant le QR du tontinier. */
export function ReceiptView() {
  const params = useSearchParams();
  const rawToken = params.get('t') ?? '';
  const rawPayment = params.get('p');
  const token = TOKEN_RE.test(rawToken) ? rawToken : null;
  const paymentId = rawPayment && isUuid(rawPayment) ? rawPayment : null;
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    publicSupabase
      .rpc('get_receipt', { p_token: token, p_payment: paymentId })
      .then(({ data, error }) => {
        if (!alive) return;
        // Fonction absente côté serveur (migration pas encore appliquée) : ce n'est pas le réseau
        if (error) return setLoad({ state: error.code === 'PGRST202' || error.code === '42883' ? 'unavailable' : 'error' });
        const parsed = parseReceipt(data);
        setLoad(parsed ? { state: 'ok', data: parsed } : { state: 'missing' });
      });
    return () => {
      alive = false;
    };
  }, [token, paymentId, attempt]);

  const retry = useCallback(() => {
    setLoad({ state: 'loading' });
    setAttempt((a) => a + 1);
  }, []);

  if (!token || load.state === 'missing') {
    return (
      <Shell>
        <Message
          title="Reçu introuvable"
          text="Ce lien n’est pas valide ou a été remplacé. Demandez à votre tontinier de vous montrer un nouveau QR code."
        />
      </Shell>
    );
  }
  if (load.state === 'unavailable') {
    return (
      <Shell>
        <Message title="Reçus bientôt disponibles" text="Le service des reçus est en cours d’activation. Réessayez un peu plus tard." />
      </Shell>
    );
  }
  if (load.state === 'error') {
    return (
      <Shell>
        <Message
          title="Connexion impossible"
          text="Vérifiez votre connexion internet, puis réessayez."
          action={
            <button type="button" onClick={retry} className="btn-primary mt-6 w-auto px-6">
              <RefreshCw className="h-4 w-4" /> Réessayer
            </button>
          }
        />
      </Shell>
    );
  }
  if (load.state === 'loading') return <ReceiptSkeleton />;
  return <Receipt data={load.data} />;
}

/* ── Le reçu ── */

function Receipt({ data }: { data: ReceiptData }) {
  const ref = useRef<HTMLDivElement>(null);
  const { client, collector, today, payment, payouts } = data;
  const s = useMemo(() => clientStatus(client, data.payments, today), [client, data.payments, today]);
  const cells = useMemo(() => cycleCard(client, data.payments, today), [client, data.payments, today]);
  const target = client.daily_amount * client.cycle_days;
  const brand = collector.business_name || collector.full_name || 'Votre tontinier';
  const place = [collector.area, collector.city].filter(Boolean).join(', ');

  return (
    <Shell brand={brand}>
      <div ref={ref} className="bg-background pb-2 print:pb-0">
        {/* En-tête du reçu (repris dans l'image enregistrée) */}
        <div className="flex items-center gap-3 px-1 pb-5 pt-2">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary">
            <LogoMark tone="white" className="h-7" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-lg font-black tracking-tight text-foreground">{brand}</p>
            <p className="truncate text-sm text-muted-foreground">
              {collector.business_name && collector.full_name ? collector.full_name : 'Tontine'}
              {place && ` · ${place}`}
            </p>
          </div>
        </div>

        <div className="stack">
          {/* Le versement */}
          {payment ? (
            <div className="tile p-5">
              <p className="text-sm text-muted-foreground">Versement reçu</p>
              <p className="mt-1 text-4xl font-black tracking-tight text-primary">{formatFCFA(payment.amount)}</p>
              <p className="mt-1 text-sm text-foreground">
                {formatDayLong(payment.paid_on)}
                {payment.amount % client.daily_amount === 0 && payment.amount > client.daily_amount && (
                  <span className="text-muted-foreground"> · {plural(payment.amount / client.daily_amount, 'mise')}</span>
                )}
              </p>
            </div>
          ) : (
            <div className="tile p-5">
              <p className="text-sm text-muted-foreground">État de la carte au</p>
              <p className="mt-1 text-2xl font-black tracking-tight text-foreground">{formatDayLong(today)}</p>
            </div>
          )}

          {/* Le client et son cycle */}
          <div className="tile p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-lg font-bold text-foreground">{client.full_name}</p>
                <p className="text-sm text-muted-foreground">Mise de {formatFCFA(client.daily_amount)} par jour</p>
              </div>
              <StateLabel s={s} />
            </div>
            <p className="mt-5 text-3xl font-black tracking-tight text-foreground">{formatFCFA(s.paidInCycle)}</p>
            <p className="text-sm text-muted-foreground">versés sur {formatFCFA(target)}</p>
            <div className="mt-4 h-2 overflow-hidden rounded-full" style={{ background: 'var(--field)' }}>
              <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (s.paidDays / client.cycle_days) * 100)}%` }} />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
              <Fact label="Mises" value={`${Math.min(s.paidDays, client.cycle_days)}/${client.cycle_days}`} />
              <Fact label="Début" value={formatDayShort(client.cycle_start)} />
              <Fact label="Fin" value={formatDayShort(addDays(client.cycle_start, client.cycle_days - 1))} />
            </div>
            {s.paidInCycle > 0 && (
              <p className="mt-4 text-xs text-muted-foreground">
                En fin de cycle : {formatFCFA(s.payoutDue)} à recevoir (commission du tontinier : {formatFCFA(s.commission)}, une mise).
              </p>
            )}
          </div>
        </div>

        <h2 className="mb-2 mt-6 text-sm font-bold uppercase tracking-wider text-muted-foreground">Votre carte</h2>
        <CycleGrid key={cells.length} cells={cells} />

        {payouts.length > 0 && (
          <>
            <h2 className="mb-2 mt-6 text-sm font-bold uppercase tracking-wider text-muted-foreground">Vos dernières remises</h2>
            <div className="stack">
              {payouts.map((o, i) => (
                <div key={i} className="tile flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-sm text-foreground">{formatDayLong(o.paid_on)}</span>
                  <span className="text-sm font-bold text-foreground">{formatFCFA(o.amount)}</span>
                </div>
              ))}
            </div>
          </>
        )}

        <Mentions data={data} />

        <p className="mt-6 text-center text-[11px] leading-relaxed text-muted-foreground">
          Reçu établi le {formatDayLong(today)} à partir du carnet de votre tontinier.
          <br />
          Gardez-le : il fait foi de vos versements enregistrés.
        </p>
      </div>

      <Actions target={ref} fileName={`recu-${slug(client.full_name)}-${payment?.paid_on ?? today}.png`} />
    </Shell>
  );
}

function StateLabel({ s }: { s: ClientStatus }) {
  const label =
    s.state === 'en_retard'
      ? `${plural(s.lateDays, 'mise')} en retard`
      : s.state === 'a_remettre'
        ? 'Cycle terminé'
        : s.state === 'en_avance'
          ? 'En avance'
          : 'À jour';
  return (
    <span
      className={cn(
        'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold',
        s.state === 'en_retard' ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'
      )}
    >
      {label}
    </span>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl px-3 py-2" style={{ background: 'var(--field)' }}>
      <p className="text-muted-foreground">{label}</p>
      <p className="font-semibold text-foreground">{value}</p>
    </div>
  );
}

/** Mentions et contacts du tontinier (uniquement ce qu'il a choisi de renseigner). */
function Mentions({ data }: { data: ReceiptData }) {
  const c = data.collector;
  const lines: { icon: typeof Phone; text: string; href?: string }[] = [];
  if (c.phone) lines.push({ icon: Phone, text: c.phone, href: `tel:${c.phone.replace(/[^\d+]/g, '')}` });
  if (c.whatsapp) lines.push({ icon: Smartphone, text: `WhatsApp ${c.whatsapp}`, href: `https://wa.me/${c.whatsapp.replace(/\D/g, '')}` });
  if (c.momo_number) lines.push({ icon: Smartphone, text: `Mobile Money ${c.momo_number}` });
  if (c.address || c.area || c.city) lines.push({ icon: MapPin, text: [c.address, c.area, c.city].filter(Boolean).join(', ') });
  if (c.collection_hours) lines.push({ icon: Clock, text: c.collection_hours });
  if (!c.receipt_note && lines.length === 0) return null;

  return (
    <>
      <h2 className="mb-2 mt-6 text-sm font-bold uppercase tracking-wider text-muted-foreground">Votre tontinier</h2>
      <div className="tile space-y-3 p-5">
        {c.receipt_note && <p className="whitespace-pre-line text-sm text-foreground">{c.receipt_note}</p>}
        {lines.map((l) => (
          <p key={l.text} className="flex items-start gap-2.5 text-sm text-foreground">
            <l.icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            {l.href ? (
              <a href={l.href} rel="noopener noreferrer" className="font-medium underline-offset-2 hover:underline">
                {l.text}
              </a>
            ) : (
              <span>{l.text}</span>
            )}
          </p>
        ))}
      </div>
    </>
  );
}

/* ── Enregistrer, imprimer, partager ── */

function Actions({ target, fileName }: { target: React.RefObject<HTMLDivElement | null>; fileName: string }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const saveImage = async () => {
    if (!target.current || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const { toBlob } = await import('html-to-image');
      const node = target.current;
      const blob = await toBlob(node, {
        pixelRatio: 2,
        backgroundColor: getComputedStyle(document.body).backgroundColor,
        style: { padding: '20px' },
        width: node.offsetWidth + 40,
        height: node.offsetHeight + 40,
      });
      if (!blob) throw new Error('image vide');
      const file = new File([blob], fileName, { type: 'image/png' });
      // iPhone : la feuille de partage propose « Enregistrer l'image »
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'Mon reçu de tontine' });
        } catch {
          /* partage annulé */
        }
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const shareLink = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Mon reçu de tontine', url });
      } catch {
        /* annulé */
      }
    } else {
      await navigator.clipboard?.writeText(url).catch(() => {});
    }
  };

  return (
    <div className="mt-6 print:hidden">
      <button type="button" onClick={saveImage} disabled={busy} className="btn-primary h-14 text-base">
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
        Enregistrer l’image
      </button>
      <div className="row mt-[3px]">
        <button type="button" onClick={() => window.print()} className="btn-soft text-sm">
          <Printer className="h-4 w-4" /> PDF
        </button>
        <button type="button" onClick={shareLink} className="btn-soft text-sm">
          <Share2 className="h-4 w-4" /> Partager
        </button>
      </div>
      {failed && (
        <p className="mt-3 text-center text-xs text-muted-foreground">
          L’image n’a pas pu être créée sur ce téléphone. Faites une capture d’écran, ou utilisez « PDF ».
        </p>
      )}
    </div>
  );
}

const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'client';

/* ── Mise en page ── */

function Shell({ children, brand }: { children: ReactNode; brand?: string }) {
  return (
    <div className="min-h-dvh bg-primary print:bg-transparent">
      <header className="flex items-center gap-2 px-5 pb-5 pt-[max(1rem,env(safe-area-inset-top))] text-white print:hidden">
        <LogoMark tone="white" className="h-7" />
        <span className="text-sm font-semibold">{brand ? 'Reçu de tontine' : 'Tontinier'}</span>
      </header>
      <main className="min-h-[calc(100dvh-4rem)] rounded-t-[1.75rem] bg-background px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-5 print:rounded-none print:p-0">
        <div className="mx-auto w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}

function Message({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-16 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
        <LogoMark className="h-8" />
      </span>
      <h1 className="mt-5 text-xl font-black tracking-tight text-foreground">{title}</h1>
      <p className="mt-2 max-w-xs text-sm text-muted-foreground">{text}</p>
      {action}
    </div>
  );
}

export function ReceiptSkeleton() {
  return (
    <Shell>
      <div aria-busy="true" aria-label="Chargement du reçu">
        <div className="flex items-center gap-3 pb-5 pt-2">
          <div className="skeleton h-12 w-12 rounded-2xl" />
          <div className="space-y-2">
            <div className="skeleton h-4 w-40 rounded" />
            <div className="skeleton h-3 w-24 rounded" />
          </div>
        </div>
        <div className="skeleton h-32 rounded-2xl" />
        <div className="skeleton mt-[3px] h-56 rounded-2xl" />
        <div className="skeleton mt-6 h-72 rounded-2xl" />
      </div>
    </Shell>
  );
}
