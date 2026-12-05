'use client';

import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { addClientWithHistory } from '@/lib/store';
import { ClientForm } from '@/components/client-form';
import { Card, PageHeader } from '@/components/carnet-ui';
import { toast } from '@/components/toast';

export default function NouveauClientPage() {
  const { user } = useAuth();
  const router = useRouter();

  return (
    <main>
      <PageHeader title="Nouveau client" subtitle="Reportez-le depuis votre carnet papier." back="/carnet/clients" />
      <Card className="p-5">
        <ClientForm
          withHistory
          submitLabel="Enregistrer le client"
          onSubmit={async (v) => {
            if (!user) return 'Session expirée.';
            const r = await addClientWithHistory(user.id, v);
            if (!r.ok) return r.error;
            toast(`${r.value.full_name} ajouté`);
            router.replace(`/carnet/client?id=${r.value.id}`);
            return null;
          }}
        />
      </Card>
    </main>
  );
}
