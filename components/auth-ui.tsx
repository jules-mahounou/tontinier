'use client';

import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { GlassScreen } from '@/components/glass-screen';
import { cn } from '@/lib/utils';

/** Cadre commun : connexion, inscription, mot de passe. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <GlassScreen>
      <main>
        <header className="mb-7">
          <h1 className="text-[1.65rem] font-black leading-tight tracking-tight text-foreground">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>}
        </header>
        {children}
      </main>
    </GlassScreen>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; trailing?: ReactNode };

/**
 * Champ à libellé intégré. Plusieurs champs dans un `.stack` / `.row` forment un
 * bloc : les bords qui se touchent restent droits (voir globals.css).
 */
export function Field({ label, hint, trailing, className, ...props }: FieldProps) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className={cn('field', trailing && 'pr-12')}>
        <span className="field-label">{label}</span>
        <input id={id} {...props} className="field-input" />
        {trailing && <span className="absolute inset-y-0 right-0 flex items-center">{trailing}</span>}
      </label>
      {hint && <p className="mt-1.5 px-1 text-xs leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function PasswordField(props: FieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <Field
      {...props}
      type={visible ? 'text' : 'password'}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          className="flex h-full w-12 items-center justify-center text-muted-foreground"
        >
          {visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </button>
      }
    />
  );
}

export function SubmitButton({ busy, children, className }: { busy?: boolean; children: ReactNode; className?: string }) {
  return (
    <button type="submit" disabled={busy} className={cn('btn-primary', className)}>
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

/** Message d'erreur ou d'information, lu par les lecteurs d'écran. */
export function Notice({ tone = 'error', children }: { tone?: 'error' | 'info'; children: ReactNode }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rc px-3.5 py-2.5 text-sm leading-relaxed',
        tone === 'error' ? 'bg-destructive/[0.08] text-destructive' : 'bg-primary/[0.08] text-foreground'
      )}
    >
      {children}
    </p>
  );
}
