import Link from 'next/link';
import type { ReferralQueueItem } from '@/lib/cases';
import { formatPesos } from '@/lib/money';

export const QUEUE_TITLE = {
  referrals: 'Referred cases',
  approvals: 'Awaiting approval',
  bookings: 'Ready to book',
} as const;
export type QueueName = keyof typeof QUEUE_TITLE;

export function isQueueName(value: string): value is QueueName {
  return Object.hasOwn(QUEUE_TITLE, value);
}

/** A role's work queue: referred cases for officers; the other queues fill in later slices. */
export function QueueView({ queue, items, count }: { queue: QueueName; items: ReferralQueueItem[]; count: number }) {
  return (
    <section>
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-bold">{QUEUE_TITLE[queue]}</h1>
        <p className="text-sm text-slate-500">{count} {count === 1 ? 'case' : 'cases'}</p>
      </div>
      {items.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-slate-600">
          No cases in this queue yet
        </p>
      ) : (
        <ul className="mt-6 flex flex-col gap-2">
          {items.map((c) => (
            <li key={c.id} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm" data-testid="queue-row">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link href={`/cases/${c.id}`} className="font-mono text-slate-900 underline">
                  {c.reference}
                </Link>
                <span>{c.applicantName}</span>
                <span className="tabular-nums">{formatPesos(c.amountCentavos)}</span>
              </div>
              <ul className="mt-1 list-disc pl-5 text-slate-600">
                {c.reasons.map((r) => (
                  <li key={r.code}>{r.label}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Shown when the API refuses the queue (403). The API is the control; this is only the message. */
export function QueueNotAllowed() {
  return (
    <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-6 text-red-800">
      Your role does not allow this queue.
    </p>
  );
}
