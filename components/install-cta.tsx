'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { CheckCircle2, Download, MoreVertical, PlusSquare, Share, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isIos, isStandalone, useInstallPrompt } from '@/components/pwa';

type Step = 'idle' | 'installed' | 'ios' | 'manual';

/**
 * Bouton « Installer l'app ».
 * - Android / Chrome / Edge : fenêtre d'installation du navigateur.
 * - iPhone : « Partager → Sur l'écran d'accueil » (Apple n'a pas d'installation automatique).
 * - Ailleurs : instructions, ou accès direct dans le navigateur.
 */
export function InstallCTA({ className, variant = 'light' }: { className?: string; variant?: 'light' | 'brand' }) {
  const { canInstall, install } = useInstallPrompt();
  const [step, setStep] = useState<Step>('idle');

  const handleClick = async () => {
    if (canInstall) {
      if ((await install()) === 'accepted') setStep('installed');
      return;
    }
    setStep(isIos() ? 'ios' : 'manual');
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          'inline-flex h-14 items-center justify-center gap-2 rounded-2xl px-6 text-base font-semibold transition-transform active:scale-[0.98]',
          variant === 'light' ? 'bg-white text-tontine-orange' : 'bg-tontine-orange text-white',
          className
        )}
      >
        <Download className="h-5 w-5" />
        Installer l&apos;app
      </button>

      <Dialog.Root open={step !== 'idle'} onOpenChange={(o) => !o && setStep('idle')}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in" />
          <Dialog.Content className="glass fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-3xl p-6 text-foreground shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95">
            <Dialog.Close aria-label="Fermer" className="absolute right-4 top-4 text-muted-foreground">
              <X className="h-5 w-5" />
            </Dialog.Close>

            {step === 'installed' && (
              <>
                <Dialog.Title className="flex items-center gap-2 text-lg font-bold">
                  <CheckCircle2 className="h-5 w-5 text-tontine-orange" /> Tontinier est installé
                </Dialog.Title>
                <Dialog.Description className="mt-2 text-sm text-muted-foreground">
                  L’icône est sur votre écran d’accueil. L’app fonctionne même sans internet.
                </Dialog.Description>
                <a href="/start" className="btn-primary mt-5">
                  Ouvrir Tontinier
                </a>
              </>
            )}

            {step === 'ios' && (
              <>
                <Dialog.Title className="text-lg font-bold">Installer sur iPhone</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                  Dans <b>Safari</b>, en deux gestes :
                </Dialog.Description>
                <ol className="mt-4 space-y-3 text-sm">
                  <li className="flex items-center gap-3">
                    <Share className="h-5 w-5 shrink-0 text-tontine-orange" /> Touchez <b>Partager</b> en bas de l’écran
                  </li>
                  <li className="flex items-center gap-3">
                    <PlusSquare className="h-5 w-5 shrink-0 text-tontine-orange" /> Choisissez <b>Sur l’écran d’accueil</b>
                  </li>
                </ol>
                <a href="/start" className="mt-5 block text-center text-sm text-muted-foreground underline underline-offset-4">
                  Continuer dans le navigateur
                </a>
              </>
            )}

            {step === 'manual' && (
              <>
                <Dialog.Title className="text-lg font-bold">Installer Tontinier</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                  Sur Android, dans Chrome :
                </Dialog.Description>
                <ol className="mt-4 space-y-3 text-sm">
                  <li className="flex items-center gap-3">
                    <MoreVertical className="h-5 w-5 shrink-0 text-tontine-orange" /> Touchez le menu <b>⋮</b> en haut à droite
                  </li>
                  <li className="flex items-center gap-3">
                    <Download className="h-5 w-5 shrink-0 text-tontine-orange" /> Choisissez <b>Installer l’application</b>
                  </li>
                </ol>
                <a href="/start" className="btn-primary mt-5">
                  Utiliser dans le navigateur
                </a>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

/** Page d'accueil ouverte depuis l'app installée : aller directement à l'app. */
export function StandaloneRedirect() {
  const router = useRouter();
  useEffect(() => {
    if (isStandalone()) router.replace('/start');
  }, [router]);
  return null;
}
