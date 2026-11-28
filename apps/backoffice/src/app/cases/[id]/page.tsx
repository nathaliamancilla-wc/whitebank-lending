import { notFound } from 'next/navigation';
import type { CaseView } from '@/lib/cases';
import { serverApiFetch } from '@/lib/server-api';
import type { StaffUser } from '@/lib/session';
import { CaseDetail } from './case-detail';

export const dynamic = 'force-dynamic';

/**
 * Case detail, read from the API on every request, so a reload shows exactly
 * what is stored (A3). A case the user may not see is a 404 from the API and
 * the console's not-found page here; a malformed ID (400) is treated the same.
 * The case is fetched first, then the signed-in user (to choose which actions
 * to show).
 */
export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await serverApiFetch(`/cases/${encodeURIComponent(id)}`);
  if (res.status === 404 || res.status === 400) notFound();
  if (!res.ok) throw new Error(`Could not load the case (${res.status}).`);
  const loanCase = (await res.json()) as CaseView;
  // Who is looking decides which buttons to show; the API decides what is allowed.
  const me = await serverApiFetch('/auth/me');
  if (!me.ok) throw new Error(`Could not load the signed-in user (${me.status}).`);
  return <CaseDetail loanCase={loanCase} viewer={(await me.json()) as StaffUser} />;
}
