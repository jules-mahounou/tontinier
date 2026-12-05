'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Download, MoreVertical, PlusSquare, Share } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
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

      <Dialog open={step !== 'idle'} onOpenChange={(o) => !o && setStep('idle')}>
        <DialogContent className="sm:max-w-sm">

            {step === 'installed' && (
              <>
                <DialogHeader><DialogTitle className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-tontine-orange" /> Tontinier est installé
                </DialogTitle>
                <DialogDescription>
                  L’icône est sur votre écran d’accueil. L’app fonctionne même sans internet.
                </DialogDescription></DialogHeader>
                <a href="/start" className="btn-primary mb-2">
                  Ouvrir Tontinier
                </a>
              </>
            )}

            {step === 'ios' && (
              <>
                <DialogHeader><DialogTitle>Installer sur iPhone</DialogTitle>
                <DialogDescription>
                  Dans <b>Safari</b>, en deux gestes :
                </DialogDescription></DialogHeader>
                <ol className="space-y-3 text-sm">
                  <li className="flex items-center gap-3">
                    <Share className="h-5 w-5 shrink-0 text-tontine-orange" /> Touchez <b>Partager</b> en bas de l’écran
                  </li>
                  <li className="flex items-center gap-3">
                    <PlusSquare className="h-5 w-5 shrink-0 text-tontine-orange" /> Choisissez <b>Sur l’écran d’accueil</b>
                  </li>
                </ol>
                <a href="/start" className="mb-2 block text-center text-sm text-muted-foreground underline underline-offset-4">
                  Continuer dans le navigateur
                </a>
              </>
            )}

            {step === 'manual' && (
              <>
                <DialogHeader><DialogTitle>Installer Tontinier</DialogTitle>
                <DialogDescription>
                  Sur Android, dans Chrome :
                </DialogDescription></DialogHeader>
                <ol className="space-y-3 text-sm">
                  <li className="flex items-center gap-3">
                    <MoreVertical className="h-5 w-5 shrink-0 text-tontine-orange" /> Touchez le menu <b>⋮</b> en haut à droite
                  </li>
                  <li className="flex items-center gap-3">
                    <Download className="h-5 w-5 shrink-0 text-tontine-orange" /> Choisissez <b>Installer l’application</b>
                  </li>
                </ol>
                <a href="/start" className="btn-primary mb-2">
                  Utiliser dans le navigateur
                </a>
              </>
            )}
        </DialogContent>
      </Dialog>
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
