import { AlarmClock, Banknote, CircleCheck, FilePlus, Gavel, Hourglass, Inbox, Landmark, PlugZap, Scale, ShieldAlert, TriangleExclamationPoint } from 'lucide-react';
import Link from 'next/link';
import { queueTrail } from '@/components/shell/nav-config';
import { GettingStarted } from '@/components/shell/getting-started';
import { PageHeader } from '@/components/shell/page-header';
import { buttonClass } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiTile } from '@/components/ui/kpi-tile';
import type { ApprovalQueueItem, BookingQueueItem, ReferralQueueItem } from '@/lib/cases';
import { formatWaiting, serverNow } from '@/lib/format';
import type { QueueRole } from '@/lib/getting-started';
import { formatPesos } from '@/lib/money';
import { approvalKpis, bookingKpis, referralKpis } from '@/lib/queue-kpis';
import { ApprovalTable, BookingStageTable, ReferralTable } from './queue-tables';

export const QUEUE_TITLE = {
  referrals: 'Referred cases',
  approvals: 'Awaiting approval',
  bookings: 'Bookings',
} as const;
export type QueueName = keyof typeof QUEUE_TITLE;

export function isQueueName(value: string): value is QueueName {
  return Object.hasOwn(QUEUE_TITLE, value);
}

/** Whose queue it is, and how the page introduces it. */
const QUEUE_META: Record<QueueName, { role: QueueRole; icon: typeof Inbox; description: string }> = {
  referrals: {
    role: 'LOAN_OFFICER',
    icon: Inbox,
    description: 'Your applications the automated decision referred for review. Open one to see why, then recommend a decision.',
  },
  approvals: {
    role: 'APPROVER',
    icon: Gavel,
    description: 'Loan officers’ recommendations waiting for an approver, oldest first. Cases you cannot approve are flagged.',
  },
  bookings: {
    role: 'LOAN_OPERATIONS',
    icon: Landmark,
    description: 'Signed loans to book into the core and disburse. A different loan operations user checks every booking.',
  },
};

const BOOKING_SECTIONS = [
  { stage: 'READY_TO_PREPARE', title: 'Ready to prepare' },
  { stage: 'AWAITING_CHECK', title: 'Awaiting check' },
  { stage: 'EXCEPTION', title: 'Exceptions' },
] as const;

type Items = ReferralQueueItem[] | ApprovalQueueItem[] | BookingQueueItem[];

/** "How long it has waited" per case, worked out once here on the server. */
function waitingTimes(queue: QueueName, items: Items, now: number): Record<string, string> {
  const since = (i: ReferralQueueItem | ApprovalQueueItem | BookingQueueItem) =>
    queue === 'referrals' ? (i as ReferralQueueItem).decidedAt : queue === 'approvals' ? (i as ApprovalQueueItem).recommendation.recommendedAt : (i as BookingQueueItem).updatedAt;
  return Object.fromEntries(items.map((i) => [i.id, formatWaiting(since(i), now)]));
}

function KpiRow({ children }: { children: React.ReactNode }) {
  return <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}

function ReferralKpis({ items, now }: { items: ReferralQueueItem[]; now: number }) {
  const k = referralKpis(items);
  return (
    <KpiRow>
      <KpiTile icon={Inbox} label="Referred to you" value={k.count} sub="awaiting your recommendation" />
      <KpiTile icon={Banknote} label="Total requested" value={formatPesos(k.requestedCentavos)} tone="blue" />
      <KpiTile icon={Hourglass} label="Oldest waiting" value={k.oldestSince ? formatWaiting(k.oldestSince, now) : '—'} sub="since the decision" tone="gold" />
      <KpiTile icon={PlugZap} label="Provider outages" value={k.providerOutages} sub="referred because a service was down" tone={k.providerOutages > 0 ? 'red' : 'green'} />
    </KpiRow>
  );
}

function ApprovalKpis({ items }: { items: ApprovalQueueItem[] }) {
  const k = approvalKpis(items);
  return (
    <KpiRow>
      <KpiTile icon={Gavel} label="Waiting on an approver" value={k.count} sub="oldest first" />
      <KpiTile icon={CircleCheck} label="Within your authority" value={k.approvable} tone="green" />
      <KpiTile icon={ShieldAlert} label="Above your authority" value={k.aboveAuthority} sub="you can still decline" tone={k.aboveAuthority > 0 ? 'red' : 'green'} />
      <KpiTile icon={Scale} label="Overrides" value={k.overrides} sub="counter-offer or decline recommended" tone="gold" />
    </KpiRow>
  );
}

function BookingKpis({ items }: { items: BookingQueueItem[] }) {
  const k = bookingKpis(items);
  return (
    <KpiRow>
      <KpiTile icon={Landmark} label="Ready to prepare" value={k.ready} sub="signed, checklist next" />
      <KpiTile icon={AlarmClock} label="Awaiting check" value={k.awaitingCheck} sub="needs a second user" tone="gold" />
      <KpiTile icon={TriangleExclamationPoint} label="Exceptions" value={k.exceptions} sub="failed booking or disbursement" tone={k.exceptions > 0 ? 'red' : 'green'} />
      <KpiTile icon={Banknote} label="In the pipeline" value={formatPesos(k.totalCentavos)} tone="blue" />
    </KpiRow>
  );
}

/** The bookings queue in three sections (A-40); "Exceptions" is the exception queue of X2. */
function BookingSections({ items, waiting }: { items: BookingQueueItem[]; waiting: Record<string, string> }) {
  return (
    <div className="flex flex-col gap-5">
      {BOOKING_SECTIONS.map(({ stage, title }) => {
        const rows = items.filter((i) => i.stage === stage);
        return (
          <section key={stage} aria-label={title}>
            <Card title={title} tag={`${rows.length} ${rows.length === 1 ? 'case' : 'cases'}`} flush className={stage === 'EXCEPTION' && rows.length > 0 ? 'ring-2 ring-red-100' : ''}>
              <BookingStageTable items={rows} waiting={waiting} title={title} />
            </Card>
          </section>
        );
      })}
    </div>
  );
}

/**
 * A role's work queue and home page: referred cases for officers, cases
 * awaiting approval for approvers, bookings for loan operations. KPI tiles
 * come from the queue's own items; nothing here decides anything.
 */
export function QueueView({ queue, items, count, now: givenNow }: { queue: QueueName; items: Items; count: number; now?: number }) {
  const now = givenNow ?? serverNow();
  const meta = QUEUE_META[queue];
  const waiting = waitingTimes(queue, items, now);
  const newApplication =
    queue === 'referrals' ? (
      <Link href="/cases/new" className={buttonClass('primary', 'md')}>
        <FilePlus aria-hidden="true" size={16} />
        New application
      </Link>
    ) : undefined;

  return (
    <section>
      <PageHeader
        icon={meta.icon}
        title={QUEUE_TITLE[queue]}
        description={meta.description}
        trail={queueTrail(meta.role)}
        actions={newApplication}
        meta={
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
            {count} {count === 1 ? 'case' : 'cases'}
          </p>
        }
      />
      <GettingStarted role={meta.role} />
      {items.length === 0 ? (
        <Card>
          <EmptyState icon={meta.icon} title="No cases in this queue yet">
            {queue === 'referrals'
              ? 'Cases the automated decision refers to a person will appear here.'
              : queue === 'approvals'
                ? 'Recommendations from loan officers will appear here.'
                : 'Signed loans ready to book will appear here.'}
          </EmptyState>
        </Card>
      ) : (
        <>
          {queue === 'referrals' && <ReferralKpis items={items as ReferralQueueItem[]} now={now} />}
          {queue === 'approvals' && <ApprovalKpis items={items as ApprovalQueueItem[]} />}
          {queue === 'bookings' && <BookingKpis items={items as BookingQueueItem[]} />}
          {queue === 'bookings' ? (
            <BookingSections items={items as BookingQueueItem[]} waiting={waiting} />
          ) : (
            <Card flush>
              {queue === 'approvals' ? (
                <ApprovalTable items={items as ApprovalQueueItem[]} waiting={waiting} />
              ) : (
                <ReferralTable items={items as ReferralQueueItem[]} waiting={waiting} />
              )}
            </Card>
          )}
        </>
      )}
    </section>
  );
}

/** Shown when the API refuses the queue (403). The API is the control; this is only the message. */
export function QueueNotAllowed() {
  return (
    <div role="alert">
      <Callout tone="bad" title="Your role does not allow this queue." />
    </div>
  );
}
