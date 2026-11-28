import { notFound } from 'next/navigation';
import type { ApprovalQueueItem, BookingQueueItem, ReferralQueueItem } from '@/lib/cases';
import { serverApiFetch } from '@/lib/server-api';
import { isQueueName, QueueNotAllowed, QueueView } from '../queue-view';

export const dynamic = 'force-dynamic';

export default async function QueuePage({ params }: { params: Promise<{ queue: string }> }) {
  const { queue } = await params;
  if (!isQueueName(queue)) notFound();

  const res = await serverApiFetch(`/queues/${queue}`);
  if (res.status === 403) return <QueueNotAllowed />;
  if (!res.ok) throw new Error(`Could not load the ${queue} queue (${res.status}).`);
  const { items, count } = (await res.json()) as { items: ReferralQueueItem[] | ApprovalQueueItem[] | BookingQueueItem[]; count: number };
  return <QueueView queue={queue} items={items} count={count} />;
}
