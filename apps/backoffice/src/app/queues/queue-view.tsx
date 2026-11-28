import Link from 'next/link';
import { APPROVAL_BLOCK_FLAG, type ApprovalQueueItem, type BookingQueueItem, recommendationTerms, type ReferralQueueItem, STATUS_LABEL } from '@/lib/cases';
import { formatPesos } from '@/lib/money';

export const QUEUE_TITLE = {
  referrals: 'Referred cases',
  approvals: 'Awaiting approval',
  bookings: 'Bookings',
} as const;
export type QueueName = keyof typeof QUEUE_TITLE;

export function isQueueName(value: string): value is QueueName {
  return Object.hasOwn(QUEUE_TITLE, value);
}

const BOOKING_SECTIONS = [
  { stage: 'READY_TO_PREPARE', title: 'Ready to prepare' },
  { stage: 'AWAITING_CHECK', title: 'Awaiting check' },
  { stage: 'EXCEPTION', title: 'Exceptions' },
] as const;

/** The bookings queue in three sections (A-40); "Exceptions" is the exception queue of X2. */
function BookingSections({ items }: { items: BookingQueueItem[] }) {
  return (
    <div className="mt-6 flex flex-col gap-6">
      {BOOKING_SECTIONS.map(({ stage, title }) => {
        const rows = items.filter((i) => i.stage === stage);
        return (
          <section key={stage} aria-label={title}>
            <h2 className="text-lg font-semibold">
              {title} <span className="text-sm font-normal text-slate-500">({rows.length})</span>
            </h2>
            {rows.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">None</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-2">
                {rows.map((c) => (
                  <li key={c.id} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm" data-testid="queue-row">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <Link href={`/cases/${c.id}`} className="font-mono text-slate-900 underline">
                        {c.reference}
                      </Link>
                      <span>{c.applicantName}</span>
                      <span className="tabular-nums">{formatPesos(c.amountCentavos)}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold">{STATUS_LABEL[c.status]}</span>
                    </div>
                    {c.preparedBy && <p className="mt-1 text-slate-600">Prepared by {c.preparedBy.displayName}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/**
 * The approvals queue (A-48): every case awaiting approval, oldest first, with
 * the recommendation and a flag when the signed-in approver cannot approve it.
 */
function ApprovalRows({ items }: { items: ApprovalQueueItem[] }) {
  return (
    <ul className="mt-6 flex flex-col gap-2">
      {items.map((c) => (
        <li key={c.id} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm" data-testid="queue-row">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <Link href={`/cases/${c.id}`} className="font-mono text-slate-900 underline">
              {c.reference}
            </Link>
            <span>{c.applicantName}</span>
            <span className="tabular-nums">
              {formatPesos(c.recommendation.amountCentavos ?? c.requested.amountCentavos)}, {c.recommendation.tenorMonths ?? c.requested.tenorMonths} months
            </span>
          </div>
          <p className="mt-1 text-slate-600">
            {recommendationTerms(c.recommendation)}
            {c.recommendation.overrideReason ? ` (${c.recommendation.overrideReason.label})` : ''}, recommended by {c.recommendation.recommendedBy.displayName}
            {c.score !== null ? ` · score ${c.score} (grade ${c.grade})` : ' · not scored'}
          </p>
          {c.notApprovableReason && (
            <p className="mt-1 font-semibold text-amber-800" data-testid="approval-flag">
              {APPROVAL_BLOCK_FLAG[c.notApprovableReason]}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

/** A role's work queue: referred cases for officers, cases awaiting approval for approvers, bookings for loan operations. */
export function QueueView({ queue, items, count }: { queue: QueueName; items: ReferralQueueItem[] | ApprovalQueueItem[] | BookingQueueItem[]; count: number }) {
  return (
    <section>
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-bold">{QUEUE_TITLE[queue]}</h1>
        <p className="text-sm text-slate-500">{count} {count === 1 ? 'case' : 'cases'}</p>
      </div>
      {items.length > 0 && queue === 'bookings' ? (
        <BookingSections items={items as BookingQueueItem[]} />
      ) : items.length > 0 && queue === 'approvals' ? (
        <ApprovalRows items={items as ApprovalQueueItem[]} />
      ) : items.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-slate-600">
          No cases in this queue yet
        </p>
      ) : (
        <ul className="mt-6 flex flex-col gap-2">
          {(items as ReferralQueueItem[]).map((c) => (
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
