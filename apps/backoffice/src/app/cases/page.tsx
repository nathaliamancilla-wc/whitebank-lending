import { redirect } from 'next/navigation';
import type { CaseListItem } from '@/lib/cases';
import { serverApiFetch } from '@/lib/server-api';
import { MyApplications } from './my-applications';

export const dynamic = 'force-dynamic';

/**
 * "My applications": read from the API on every request, so a reload shows
 * what is stored. A role the API refuses (403) is sent home to its own queue;
 * the API stays the control.
 */
export default async function MyApplicationsPage() {
  const res = await serverApiFetch('/cases');
  if (res.status === 403) return redirect('/');
  if (!res.ok) throw new Error(`Could not load your applications (${res.status}).`);
  const { items } = (await res.json()) as { items: CaseListItem[] };
  return <MyApplications items={items} />;
}
