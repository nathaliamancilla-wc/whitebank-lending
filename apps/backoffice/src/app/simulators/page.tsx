import { SlidersHorizontal } from 'lucide-react';
import { LoadFailed } from '@/components/load-failed';
import { PageHeader } from '@/components/shell/page-header';
import type { SimulatorView } from '@/lib/cases';
import { requestIdFrom } from '@/lib/problem';
import { serverApiFetch } from '@/lib/server-api';
import { SimulatorControls } from './simulator-controls';

export const dynamic = 'force-dynamic';

/** "Simulator controls" for every role (A-26): switch a simulated provider into a failure mode for the demo. */
export default async function SimulatorsPage() {
  const res = await serverApiFetch('/simulators');
  // A plain page with the request ID, never the response's text (design D18).
  if (!res.ok) return <LoadFailed what="The simulators" requestId={await requestIdFrom(res)} />;
  const { items } = (await res.json()) as { items: SimulatorView[] };
  return (
    <section>
      <PageHeader
        icon={SlidersHorizontal}
        title="Simulator controls"
        description="The external services this demo talks to are simulated. Make one fail to see how the console stays safe."
        trail={[{ label: 'Demo tools' }, { label: 'Simulator controls' }]}
      />
      <SimulatorControls initial={items} />
    </section>
  );
}
