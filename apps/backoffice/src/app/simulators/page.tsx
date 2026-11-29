import { SlidersHorizontal } from 'lucide-react';
import { redirect } from 'next/navigation';
import { LoadFailed } from '@/components/load-failed';
import { PageHeader } from '@/components/shell/page-header';
import type { SimulatorView } from '@/lib/cases';
import { requestIdFrom } from '@/lib/problem';
import { serverApiFetch } from '@/lib/server-api';
import { SimulatorControls } from './simulator-controls';

export const dynamic = 'force-dynamic';

/**
 * "Simulator controls": the testing account switches a simulated provider into
 * a failure mode (A-65). A staff role, refused by the API (403), is sent home
 * to its own queue (as A-63); the API stays the control.
 */
export default async function SimulatorsPage() {
  const res = await serverApiFetch('/simulators');
  if (res.status === 403) return redirect('/');
  // A plain page with the request ID, never the response's text (design D18).
  if (!res.ok) return <LoadFailed what="The simulators" requestId={await requestIdFrom(res)} />;
  const { items } = (await res.json()) as { items: SimulatorView[] };
  return (
    <section>
      <PageHeader
        icon={SlidersHorizontal}
        title="Simulator controls"
        description="The external services Lending talks to are simulated. Make one fail to test how the console stays safe."
        trail={[{ label: 'Testing' }, { label: 'Simulator controls' }]}
      />
      <SimulatorControls initial={items} />
    </section>
  );
}
