'use client';

import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { addClientWithHistory } from '@/lib/store';
import { ClientForm } from '@/components/client-form';
import { closePanel, usePanel } from '@/components/app-actions';
import { toast } from '@/components/toast';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/** Nouveau client : fenêtre sur ordinateur, feuille du bas sur téléphone. */
export function NewClientDialog() {
  const panel = usePanel();
  const { user } = useAuth();
  const router = useRouter();
  const open = panel?.kind === 'new-client';

  return (
    <Dialog open={open} onOpenChange={(o) => !o && closePanel()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Nouveau client</DialogTitle>
          <DialogDescription>Reportez-le depuis votre carnet papier.</DialogDescription>
        </DialogHeader>
        {open && (
          <ClientForm
            withHistory
            initialName={panel.name}
            submitLabel="Enregistrer le client"
            onSubmit={async (v) => {
              if (!user) return 'Session expirée.';
              const r = await addClientWithHistory(user.id, v);
              if (!r.ok) return r.error;
              closePanel();
              toast(v.paid_days.length ? `${r.value.full_name} ajouté avec ${v.paid_days.length} mise(s)` : `${r.value.full_name} ajouté`);
              router.push(`/carnet/client?id=${r.value.id}`);
              return null;
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
