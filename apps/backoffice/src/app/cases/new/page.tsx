import { FilePlus, Info } from 'lucide-react';
import { pageTrail } from '@/components/shell/nav-config';
import { PageHeader } from '@/components/shell/page-header';
import { RoleNotAllowed } from '@/components/role-not-allowed';
import { Callout } from '@/components/ui/callout';
import { Card } from '@/components/ui/card';
import type { Applicant } from '@/lib/cases';
import { serverApiFetch } from '@/lib/server-api';
import { ApplicationForm } from './application-form';

export const dynamic = 'force-dynamic';

/** New application for loan officers. Other roles get the API's 403 as a message, and no form. */
export default async function NewApplicationPage() {
  const res = await serverApiFetch('/applicants');
  if (res.status === 403) return <RoleNotAllowed />;
  if (!res.ok) throw new Error(`Could not load the applicants (${res.status}).`);
  const { items } = (await res.json()) as { items: Applicant[] };
  return (
    <section>
      <PageHeader
        icon={FilePlus}
        title="New application"
        description="Capture a personal loan application. The automated decision runs as soon as you submit it."
        trail={pageTrail('LOAN_OFFICER', '/cases/new', { group: 'Applications', label: 'New application' })}
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card title="Application" tag="Personal loan PL v1">
          <ApplicationForm applicants={items} />
        </Card>
        <div className="flex flex-col gap-4">
          <Callout tone="info" icon={Info} title="Personal loan limits">
            ₱20,000 to ₱500,000 in whole pesos, over 6 to 36 months. Above ₱300,000 the case always goes to a person.
          </Callout>
          <Callout tone="neutral" title="What happens next">
            The rules and the scorecard check the bureau, KYC/AML and core banking data. The case is approved, referred to you for review, or declined, with its reasons.
          </Callout>
        </div>
      </div>
    </section>
  );
}
