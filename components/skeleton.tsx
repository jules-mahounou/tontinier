import { cn } from '@/lib/utils';

/**
 * Squelettes : la forme de la page s'affiche tout de suite, le contenu arrive dedans.
 * Mêmes blocs et mêmes règles de coins que les vraies pages.
 */

export function Skel({ className }: { className?: string }) {
  return <div aria-hidden className={cn('skeleton', className)} />;
}

function HeaderSkel() {
  return (
    <div className="space-y-2 pb-5 pt-5">
      <Skel className="h-7 w-44 [--r:8px]" />
      <Skel className="h-4 w-32 [--r:6px]" />
    </div>
  );
}

function RowsSkel({ n = 5 }: { n?: number }) {
  return (
    <div className="stack">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="tile flex h-[60px] items-center gap-3 px-4">
          <Skel className="h-10 w-10 shrink-0 [--r:999px]" />
          <div className="flex-1 space-y-2">
            <Skel className="h-3.5 w-2/5 [--r:6px]" />
            <Skel className="h-3 w-1/4 [--r:6px]" />
          </div>
          <Skel className="h-10 w-20 [--r:12px]" />
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Chargement">
      <HeaderSkel />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:gap-8">
        <div className="space-y-3">
          <div className="stack">
            <Skel className="h-[150px]" />
            <div className="row">
              <Skel className="h-16" />
              <Skel className="h-16" />
              <Skel className="h-16" />
            </div>
          </div>
          <Skel className="h-[200px]" />
          <div className="grid grid-cols-2 gap-3">
            <Skel className="h-[240px]" />
            <Skel className="h-[240px]" />
          </div>
        </div>
        <div className="space-y-3">
          <Skel className="h-[170px]" />
          <RowsSkel n={4} />
        </div>
      </div>
    </div>
  );
}

export function ListSkeleton() {
  return (
    <div role="status" aria-label="Chargement" className="mx-auto max-w-3xl">
      <HeaderSkel />
      <div className="mb-4 flex gap-2">
        {['w-16', 'w-32', 'w-24', 'w-24'].map((w, i) => (
          <Skel key={i} className={`h-9 shrink-0 [--r:999px] ${w}`} />
        ))}
      </div>
      <RowsSkel n={7} />
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div role="status" aria-label="Chargement">
      <HeaderSkel />
      <div className="grid gap-6 lg:grid-cols-2 xl:gap-8">
        <div className="stack">
          <Skel className="h-[210px]" />
          <Skel className="h-14" />
          <div className="row">
            <Skel className="h-12" />
            <Skel className="h-12" />
          </div>
        </div>
        <div className="space-y-3">
          <Skel className="h-[280px]" />
          <RowsSkel n={3} />
        </div>
      </div>
    </div>
  );
}

export function HistorySkeleton() {
  return (
    <div role="status" aria-label="Chargement">
      <HeaderSkel />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] xl:gap-8">
        <div className="stack">
          <Skel className="h-[150px]" />
          <div className="row">
            <Skel className="h-16" />
            <Skel className="h-16" />
          </div>
        </div>
        <div className="space-y-3">
          <Skel className="h-10" />
          <RowsSkel n={6} />
        </div>
      </div>
    </div>
  );
}
