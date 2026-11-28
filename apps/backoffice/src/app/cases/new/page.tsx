import { RoleNotAllowed } from '@/components/role-not-allowed';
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
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">New application</h1>
      <p className="text-sm text-slate-600">Personal loan: ₱20,000 to ₱500,000, 6 to 36 months.</p>
      <ApplicationForm applicants={items} />
    </section>
  );
}
