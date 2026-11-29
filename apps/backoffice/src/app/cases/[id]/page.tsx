import { notFound } from 'next/navigation';
import { LoadFailed } from '@/components/load-failed';
import type { CaseView } from '@/lib/cases';
import { requestIdFrom } from '@/lib/problem';
import { serverApiFetch } from '@/lib/server-api';
import type { StaffUser } from '@/lib/session';
import { CaseDetail } from './case-detail';

export const dynamic = 'force-dynamic';

/**
 * Case detail, read from the API on every request, so a reload shows exactly
 * what is stored (A3). A case the user may not see is a 404 from the API and
 * the console's not-found page here; a malformed ID (400) is treated the same.
 * Any other failure is a plain page with the request ID (design D9). The case
 * is fetched first, then the signed-in user (to choose which actions to show).
 */
export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await serverApiFetch(`/cases/${encodeURIComponent(id)}`);
  if (res.status === 404 || res.status === 400) notFound();
  if (!res.ok) return <LoadFailed what="This case" requestId={await requestIdFrom(res)} />;
  const loanCase = (await res.json()) as CaseView;
  // Who is looking decides which buttons to show; the API decides what is allowed.
  const me = await serverApiFetch('/auth/me');
  if (!me.ok) return <LoadFailed what="This case" requestId={await requestIdFrom(me)} />;
  return <CaseDetail loanCase={loanCase} viewer={(await me.json()) as StaffUser} />;
}
