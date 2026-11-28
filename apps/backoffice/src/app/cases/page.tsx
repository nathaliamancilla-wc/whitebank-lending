import { RoleNotAllowed } from '@/components/role-not-allowed';
import type { CaseListItem } from '@/lib/cases';
import { serverApiFetch } from '@/lib/server-api';
import { MyApplications } from './my-applications';

export const dynamic = 'force-dynamic';

/** "My applications": read from the API on every request, so a reload shows what is stored. */
export default async function MyApplicationsPage() {
  const res = await serverApiFetch('/cases');
  if (res.status === 403) return <RoleNotAllowed />;
  if (!res.ok) throw new Error(`Could not load your applications (${res.status}).`);
  const { items } = (await res.json()) as { items: CaseListItem[] };
  return <MyApplications items={items} />;
}
