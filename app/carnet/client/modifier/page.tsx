'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Archive } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useClient } from '@/lib/hooks';
import { archiveClient, updateClient } from '@/lib/store';
import { isUuid } from '@/lib/validation';
import { ClientForm } from '@/components/client-form';
import { Card, PageHeader } from '@/components/carnet-ui';
import { toast } from '@/components/toast';

export default function ModifierClientPage() {
  return (
    <Suspense fallback={null}>
      <ModifierClient />
    </Suspense>
  );
}

function ModifierClient() {
  const { user } = useAuth();
  const router = useRouter();
  const raw = useSearchParams().get('id');
  const id = raw && isUuid(raw) ? raw : null;
  const client = useClient(user?.id, id);
  const [confirmArchive, setConfirmArchive] = useState(false);

  useEffect(() => {
    if (client === null) router.replace('/carnet/clients');
  }, [client, router]);

  if (!client || !user) return null;

  return (
    <main>
      <PageHeader title="Modifier" subtitle={client.full_name} back={`/carnet/client?id=${client.id}`} />
      <Card className="p-5">
        <ClientForm
          key={client.id}
          initial={client}
          submitLabel="Enregistrer"
          onSubmit={async (v) => {
            const r = await updateClient(user.id, client.id, {
              full_name: v.full_name,
              phone: v.phone,
              daily_amount: v.daily_amount,
              cycle_days: v.cycle_days,
              cycle_start: v.cycle_start,
              note: v.note,
            });
            if (!r.ok) return r.error;
            toast('Modifications enregistrées');
            router.replace(`/carnet/client?id=${client.id}`);
            return null;
          }}
        />
      </Card>

      <div className="mt-8">
        {confirmArchive ? (
          <Card className="p-4">
            <p className="text-sm text-foreground">
              Archiver <b>{client.full_name}</b> ? Il disparaît de votre liste, mais son historique est conservé.
            </p>
            <div className="mt-3 flex gap-3">
              <button type="button" onClick={() => setConfirmArchive(false)} className="h-11 flex-1 rounded-xl border border-[var(--glass-line)] text-sm font-semibold text-muted-foreground">
                Garder
              </button>
              <button
                type="button"
                onClick={async () => {
                  await archiveClient(user.id, client.id);
                  toast(`${client.full_name} archivé`);
                  router.replace('/carnet/clients');
                }}
                className="h-11 flex-1 rounded-xl bg-destructive text-sm font-semibold text-destructive-foreground"
              >
                Archiver
              </button>
            </div>
          </Card>
        ) : (
          <button type="button" onClick={() => setConfirmArchive(true)} className="mx-auto flex items-center gap-2 text-sm font-medium text-destructive">
            <Archive className="h-4 w-4" /> Archiver ce client
          </button>
        )}
      </div>
    </main>
  );
}
