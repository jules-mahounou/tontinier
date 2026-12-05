'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Delete, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PIN_LENGTH } from '@/lib/pin';
import { GlassScreen } from '@/components/glass-screen';

interface PinPadProps {
  title: string;
  subtitle?: string;
  error?: string;
  busy?: boolean;
  /** Appelé quand tous les chiffres sont saisis. Le pavé se vide ensuite. */
  onComplete: (pin: string) => void;
  footer?: ReactNode;
}

/** Pavé numérique pour le code PIN (tactile et clavier). */
export function PinPad({ title, subtitle, error, busy, onComplete, footer }: PinPadProps) {
  const [pin, setPin] = useState('');

  const press = useCallback(
    (d: string) => {
      if (busy || pin.length >= PIN_LENGTH) return;
      const next = pin + d;
      setPin(next);
      if (next.length === PIN_LENGTH) {
        // Laisser le dernier point s'afficher avant de valider
        setTimeout(() => {
          onComplete(next);
          setPin('');
        }, 140);
      }
    },
    [busy, pin, onComplete]
  );

  const back = useCallback(() => setPin((p) => p.slice(0, -1)), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press, back]);

  return (
    <GlassScreen panelClassName="sm:max-w-sm">
      <div className="flex flex-col items-center">
        <h1 className="text-center text-xl font-black tracking-tight text-foreground">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-xs text-center text-sm leading-relaxed text-muted-foreground">{subtitle}</p>}

        <div className={cn('my-8 flex gap-3.5', error && !busy && 'animate-[shake_0.35s_ease-in-out]')} aria-live="polite">
          {Array.from({ length: PIN_LENGTH }).map((_, i) => (
            <span
              key={i}
              className={cn(
                'h-3.5 w-3.5 rounded-full border-2 transition-all duration-150',
                i < pin.length ? 'scale-110 border-primary bg-primary' : 'border-foreground/25'
              )}
            />
          ))}
          <span className="sr-only">
            {pin.length} chiffre{pin.length > 1 ? 's' : ''} sur {PIN_LENGTH}
          </span>
        </div>

        <p role="alert" className="mb-4 min-h-5 text-center text-sm text-destructive">
          {busy ? '' : error}
        </p>

        <div className="grid w-full max-w-[17.5rem] grid-cols-3 gap-3.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <Key key={d} onClick={() => press(d)} disabled={busy}>
              {d}
            </Key>
          ))}
          <span />
          <Key onClick={() => press('0')} disabled={busy}>
            0
          </Key>
          <Key onClick={back} disabled={busy || pin.length === 0} aria-label="Effacer" subtle>
            {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : <Delete className="h-6 w-6" />}
          </Key>
        </div>

        {footer && <div className="mt-8 text-center">{footer}</div>}
      </div>
    </GlassScreen>
  );
}

function Key({ children, subtle, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { subtle?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        'flex h-16 select-none items-center justify-center rounded-2xl text-2xl font-semibold text-foreground transition-[transform,background-color] active:scale-95 disabled:opacity-40 disabled:active:scale-100',
        subtle
          ? 'text-muted-foreground'
          : 'border border-[var(--glass-line)] bg-[var(--glass-strong)] active:bg-primary active:text-primary-foreground'
      )}
    >
      {children}
    </button>
  );
}
