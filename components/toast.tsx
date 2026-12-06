'use client';

import { useSyncExternalStore } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Petits messages en bas de l'écran (« Payé ✓ — Annuler »).
 * Un seul à la fois : le dernier remplace le précédent.
 */

interface Toast {
  id: number;
  message: string;
  tone: 'success' | 'error';
  actions?: ToastAction[];
}

interface ToastAction {
  label: string;
  run: () => void;
}

let current: Toast | null = null;
let seq = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(
  message: string,
  opts: { tone?: Toast['tone']; action?: ToastAction; actions?: ToastAction[]; duration?: number } = {}
) {
  const actions = opts.actions ?? (opts.action ? [opts.action] : undefined);
  current = { id: ++seq, message, tone: opts.tone ?? 'success', actions };
  if (timer) clearTimeout(timer);
  timer = setTimeout(dismiss, opts.duration ?? (actions ? 7000 : 3000));
  emit();
}

export function dismiss() {
  current = null;
  emit();
}

export function Toaster() {
  const t = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => null
  );
  if (!t) return null;
  const Icon = t.tone === 'success' ? CheckCircle2 : XCircle;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4">
      <div
        key={t.id}
        role="status"
        className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-foreground px-4 py-3 text-background shadow-2xl animate-in fade-in slide-in-from-bottom-2"
      >
        <Icon className={cn('h-5 w-5 shrink-0', t.tone === 'success' ? 'text-primary' : 'text-destructive')} />
        <p className="flex-1 text-sm font-medium">{t.message}</p>
        {t.actions?.map((a) => (
          <button
            key={a.label}
            type="button"
            onClick={() => {
              a.run();
              dismiss();
            }}
            className="shrink-0 rounded-lg px-2 py-1 text-sm font-bold text-primary"
          >
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}
