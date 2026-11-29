import { notFound, redirect } from 'next/navigation';
import { LoadFailed } from '@/components/load-failed';
import type { ApprovalQueueItem, BookingQueueItem, ReferralQueueItem } from '@/lib/cases';
import { requestIdFrom } from '@/lib/problem';
import { serverApiFetch } from '@/lib/server-api';
import { landingPathFor, type StaffUser } from '@/lib/session';
import { isQueueName, QueueNotAllowed, QueueView } from '../queue-view';

export const dynamic = 'force-dynamic';

export default async function QueuePage({ params }: { params: Promise<{ queue: string }> }) {
  const { queue } = await params;
  if (!isQueueName(queue)) notFound();

  const res = await serverApiFetch(`/queues/${queue}`);
  if (res.status === 403) {
    // Another role's queue: go to your own. If your own queue is refused, say so instead of looping.
    const me = await serverApiFetch('/auth/me');
    const home = me.ok ? landingPathFor(((await me.json()) as StaffUser).role) : null;
    if (home && home !== `/queues/${queue}`) return redirect(home);
    return <QueueNotAllowed />;
  }
  // Shown as a page, so the request ID reaches staff (design D9); never the response's own text.
  if (!res.ok) return <LoadFailed what="This queue" requestId={await requestIdFrom(res)} />;
  const { items, count } = (await res.json()) as { items: ReferralQueueItem[] | ApprovalQueueItem[] | BookingQueueItem[]; count: number };
  return <QueueView queue={queue} items={items} count={count} />;
}
