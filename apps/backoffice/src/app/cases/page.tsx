import { redirect } from 'next/navigation';
import { LoadFailed } from '@/components/load-failed';
import type { CaseListItem } from '@/lib/cases';
import { requestIdFrom } from '@/lib/problem';
import { serverApiFetch } from '@/lib/server-api';
import type { StaffUser } from '@/lib/session';
import { MyApplications } from './my-applications';

export const dynamic = 'force-dynamic';

/**
 * "My applications": read from the API on every request, so a reload shows
 * what is stored. A role the API refuses (403) is sent home to its own queue;
 * the API stays the control. Any other failure is a plain page with the
 * request ID (design D18). For the testing account the same list is "All
 * cases" (every case, read-only, A-68); the role decides only the wording.
 */
export default async function MyApplicationsPage() {
  const res = await serverApiFetch('/cases');
  if (res.status === 403) return redirect('/');
  if (!res.ok) return <LoadFailed what="Your applications" requestId={await requestIdFrom(res)} />;
  const { items } = (await res.json()) as { items: CaseListItem[] };
  const me = await serverApiFetch('/auth/me');
  const role = me.ok ? ((await me.json()) as Partial<StaffUser>).role : undefined;
  return <MyApplications items={items} scope={role === 'TEST_ADMIN' ? 'all' : 'mine'} />;
}
