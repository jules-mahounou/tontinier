'use client';

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

import { cn } from '@/lib/utils';

const Dialog = DialogPrimitive.Root;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
      className
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

/* ── Bottom sheet (mobile) ─────────────────────────────────────── */

const MOBILE_QUERY = '(max-width: 639px)';
const subscribeMobile = (cb: () => void) => {
  const mq = window.matchMedia(MOBILE_QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};
const useIsMobile = () =>
  React.useSyncExternalStore(subscribeMobile, () => window.matchMedia(MOBILE_QUERY).matches, () => false);

/** Hauteurs d'arrêt, en fraction de l'écran : réduite, normale, plein écran. */
const SNAPS = [0.5, 0.75, 0.94];
const MIN_FRACTION = 0.2;

type DragHandlers = Pick<React.HTMLAttributes<HTMLElement>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'>;
const SheetDragContext = React.createContext<DragHandlers | null>(null);

function useSheet(close: () => void) {
  const bodyRef = React.useRef<HTMLDivElement>(null);
  // Hauteurs possibles (fractions), limitées à la hauteur réelle du contenu
  const [snaps, setSnaps] = React.useState<number[] | null>(null);
  const [fraction, setFraction] = React.useState<number | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const drag = React.useRef({ startY: 0, startFraction: 0, lastY: 0, lastT: 0, velocity: 0 });

  // Une fois le contenu affiché : on mesure sa hauteur naturelle pour ne pas ouvrir plus grand que nécessaire
  React.useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const vh = window.innerHeight;
    const natural = Math.min((body.scrollHeight + 28) / vh, SNAPS[SNAPS.length - 1]);
    const list = [...new Set(SNAPS.map((s) => Number(Math.min(s, natural).toFixed(3))))];
    setSnaps(list);
    setFraction(Math.min(SNAPS[1], natural));
  }, []);

  const handlers: DragHandlers = {
    onPointerDown: (e) => {
      if (e.button !== 0 || fraction === null) return;
      // Ne pas voler le geste aux champs / boutons de l'en-tête
      if ((e.target as HTMLElement).closest('input, textarea, select, button, a')) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { startY: e.clientY, startFraction: fraction, lastY: e.clientY, lastT: e.timeStamp, velocity: 0 };
      setDragging(true);
    },
    onPointerMove: (e) => {
      if (!dragging) return;
      const d = drag.current;
      const dt = Math.max(e.timeStamp - d.lastT, 1);
      // Vitesse lissée et plafonnée (px/ms, positif = vers le bas) : un à-coup ne ferme pas le sheet
      const v = Math.max(-2, Math.min(2, (e.clientY - d.lastY) / dt));
      d.velocity = d.velocity * 0.3 + v * 0.7;
      d.lastY = e.clientY;
      d.lastT = e.timeStamp;
      const next = d.startFraction - (e.clientY - d.startY) / window.innerHeight;
      // Au-delà du plein écran : résistance élastique
      const max = SNAPS[SNAPS.length - 1];
      setFraction(next > max ? max + (next - max) * 0.2 : Math.max(next, 0.05));
    },
    onPointerUp: () => {
      if (!dragging || fraction === null || !snaps) return;
      setDragging(false);
      // Position projetée selon l'élan du geste (un coup sec va plus loin)
      const projected = fraction - (drag.current.velocity * 120) / window.innerHeight;
      if (projected < Math.max(snaps[0] - 0.15, MIN_FRACTION)) {
        close();
        return;
      }
      setFraction(snaps.reduce((best, s) => (Math.abs(s - projected) < Math.abs(best - projected) ? s : best), snaps[0]));
    },
    onPointerCancel: () => setDragging(false),
  };

  return { bodyRef, fraction, dragging, handlers };
}

const SheetContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, style, onOpenAutoFocus, ...props }, ref) => {
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const { bodyRef, fraction, dragging, handlers } = useSheet(() => closeRef.current?.click());

  return (
    <DialogPrimitive.Content
      ref={ref}
      style={{ ...style, height: fraction === null ? undefined : `calc(${fraction} * 100dvh)` }}
      onOpenAutoFocus={(e) => {
        onOpenAutoFocus?.(e);
        if (e.defaultPrevented) return;
        // Pas de focus automatique sur un champ : évite d'ouvrir le clavier et de faire défiler le contenu
        e.preventDefault();
        (e.currentTarget as HTMLElement).focus({ preventScroll: true });
      }}
      className={cn(
        className,
        // Le sheet impose sa forme, quelles que soient les classes de la fenêtre
        'fixed inset-x-0 bottom-0 top-auto left-0 z-50 flex flex-col w-full max-w-none max-h-[96dvh] translate-x-0 translate-y-0 overflow-hidden p-0 gap-0',
        'rounded-t-[28px] border-0 bg-background shadow-2xl',
        'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom duration-300',
        !dragging && 'transition-[height] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]'
      )}
      {...props}
    >
      {/* Poignée : glisser vers le haut pour agrandir, vers le bas pour réduire ou fermer */}
      <div {...handlers} className="shrink-0 touch-none cursor-grab active:cursor-grabbing pt-2.5 pb-2" aria-hidden="true">
        <div className={cn('mx-auto h-1.5 w-11 rounded-full transition-colors', dragging ? 'bg-primary' : 'bg-muted-foreground/30')} />
      </div>
      <SheetDragContext.Provider value={handlers}>
        <div
          ref={bodyRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain grid gap-4 content-start px-5"
        >
          {children}
          {/* Marge du bas en élément (et non en padding) : le pied collant descend bien jusqu'en bas */}
          <div aria-hidden="true" className="h-[env(safe-area-inset-bottom)]" />
        </div>
      </SheetDragContext.Provider>
      <DialogPrimitive.Close ref={closeRef} className="hidden" tabIndex={-1} aria-hidden="true" />
    </DialogPrimitive.Content>
  );
});
SheetContent.displayName = 'SheetContent';

/* ── Fenêtre : centrée sur ordinateur, bottom sheet sur mobile ─── */

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => {
  const isMobile = useIsMobile();
  return (
    <DialogPortal>
      <DialogOverlay />
      {isMobile ? (
        <SheetContent ref={ref} className={className} {...props}>
          {children}
        </SheetContent>
      ) : (
        <DialogPrimitive.Content
          ref={ref}
          className={cn(
            'fixed left-[50%] top-[50%] z-50 grid max-h-[90dvh] w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 overflow-y-auto bg-background p-6 shadow-2xl duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-[28px]',
            className
          )}
          {...props}
        >
          {children}
          <DialogPrimitive.Close className="absolute right-5 top-5 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" style={{ background: 'var(--field)' }}>
            <X className="h-4 w-4" />
            <span className="sr-only">Fermer</span>
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      )}
    </DialogPortal>
  );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => {
  // Dans un bottom sheet, l'en-tête reste visible en haut et sert aussi de zone de glissement
  const drag = React.useContext(SheetDragContext);
  return (
    <div
      {...(drag ?? {})}
      className={cn(
        'flex flex-col space-y-1 pr-10 text-left',
        drag && 'sticky top-0 z-10 -mx-5 px-5 pb-3 bg-background touch-none cursor-grab text-left',
        className
      )}
      {...props}
    />
  );
};
DialogHeader.displayName = 'DialogHeader';

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => {
  // Dans un bottom sheet, les boutons restent collés en bas pendant le défilement
  const inSheet = React.useContext(SheetDragContext) !== null;
  return (
    <div
      className={cn(
        'pt-1',
        inSheet && 'sticky bottom-0 z-10 -mx-5 px-5 py-3 bg-background',
        className
      )}
      {...props}
    />
  );
};
DialogFooter.displayName = 'DialogFooter';

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      'text-xl font-black leading-tight tracking-tight text-foreground',
      className
    )}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-sm text-muted-foreground', className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
