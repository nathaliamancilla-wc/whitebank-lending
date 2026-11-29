import { CircleCheck, FilePlus, Files, Hourglass, Scale } from 'lucide-react';
import Link from 'next/link';
import { pageTrail } from '@/components/shell/nav-config';
import { PageHeader } from '@/components/shell/page-header';
import { buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiTile } from '@/components/ui/kpi-tile';
import type { CaseListItem } from '@/lib/cases';
import { formatDateTime } from '@/lib/format';
import { STATUS_TONE } from '@/lib/status-tone';
import { ApplicationsTable } from './applications-table';

/** The three groups of the status-mix chart, from the status tones (token colours only). */
const MIX = [
  { key: 'progress', label: 'In progress', stroke: 'stroke-gold-500', dot: 'bg-gold-500', test: (c: CaseListItem) => ['info', 'warn'].includes(STATUS_TONE[c.status]) },
  { key: 'ok', label: 'Approved or booked', stroke: 'stroke-green-700', dot: 'bg-green-700', test: (c: CaseListItem) => STATUS_TONE[c.status] === 'ok' },
  { key: 'bad', label: 'Declined or failed', stroke: 'stroke-red-700', dot: 'bg-red-700', test: (c: CaseListItem) => STATUS_TONE[c.status] === 'bad' },
];

/** A donut of the officer's cases by status group, with the same numbers as a list for screen readers and print. */
function StatusMix({ items, tag }: { items: CaseListItem[]; tag: string }) {
  const total = items.length;
  const R = 42;
  const C = 2 * Math.PI * R;
  const counts = MIX.map((m) => items.filter(m.test).length);
  // Each arc's length and where it starts on the ring (a display ratio of case counts, not money).
  const parts = MIX.map((m, i) => ({
    ...m,
    count: counts[i],
    length: total ? (counts[i] / total) * C : 0,
    start: total ? (counts.slice(0, i).reduce((a, b) => a + b, 0) / total) * C : 0,
  }));
  return (
    <Card title="Status mix" tag={tag}>
      <div className="flex items-center gap-6">
        <svg viewBox="0 0 120 120" className="h-32 w-32 shrink-0 -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r={R} fill="none" strokeWidth="16" className="stroke-slate-100" />
          {parts.map((p) => (
            <circle key={p.key} cx="60" cy="60" r={R} fill="none" strokeWidth="16" className={p.stroke} strokeDasharray={`${p.length} ${C - p.length}`} strokeDashoffset={-p.start} />
          ))}
        </svg>
        <dl className="flex flex-col gap-2 text-[13px]" aria-label="Applications by status">
          {parts.map((p) => (
            <div key={p.key} className="flex items-center gap-2.5">
              <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${p.dot}`} />
              <dt className="text-slate-600">{p.label}</dt>
              <dd className="ml-auto pl-4 font-display text-base font-extrabold tabular-nums text-ink-800">{p.count}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}

/**
 * The officer's own cases ("My applications"), or every case for the testing
 * account ("All cases", read-only, A-68); newest first, as the API returns them.
 */
export function MyApplications({ items, scope = 'mine' }: { items: CaseListItem[]; scope?: 'mine' | 'all' }) {
  const all = scope === 'all';
  const count = (statuses: string[]) => items.filter((i) => statuses.includes(i.status)).length;
  const created = Object.fromEntries(items.map((i) => [i.id, formatDateTime(i.createdAt)]));
  const newApplication = (
    <Link href="/cases/new" className={buttonClass('primary', 'md')}>
      <FilePlus aria-hidden="true" size={16} />
      New application
    </Link>
  );

  return (
    <section>
      {all ? (
        <PageHeader
          icon={Files}
          title="All cases"
          description="Every case, newest first. Read-only: testing accounts take no case actions."
          trail={pageTrail('TEST_ADMIN', '/cases', { group: 'Testing', label: 'All cases' })}
        />
      ) : (
        <PageHeader
          icon={Files}
          title="My applications"
          description="Every application you captured, newest first, wherever it is in the pipeline."
          trail={pageTrail('LOAN_OFFICER', '/cases', { group: 'Applications', label: 'My applications' })}
          actions={newApplication}
        />
      )}
      {items.length === 0 ? (
        <Card>
          {all ? (
            <EmptyState icon={Files} title="No cases yet">
              Cases appear here as loan officers capture applications.
            </EmptyState>
          ) : (
            <EmptyState icon={Files} title="No applications yet" action={newApplication}>
              Capture a personal loan application; the decision runs as soon as you submit it.
            </EmptyState>
          )}
        </Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <KpiTile icon={Files} label="Total" value={items.length} sub={all ? 'cases in the system' : 'applications you created'} />
              <KpiTile icon={Hourglass} label="Awaiting decision" value={count(['SUBMITTED'])} sub="decision not run yet" tone="blue" />
              <KpiTile icon={Scale} label="In review" value={count(['REFERRED', 'PENDING_APPROVAL'])} sub="referred or awaiting approval" tone="gold" />
              <KpiTile icon={CircleCheck} label="Approved or booked" value={count(['APPROVED', 'SIGNED', 'PENDING_BOOKING_CHECK', 'BOOKED', 'DISBURSED'])} tone="green" />
            </div>
            <StatusMix items={items} tag={all ? 'All cases' : 'Your applications'} />
          </div>
          <Card flush>
            <ApplicationsTable items={items} created={created} />
          </Card>
        </>
      )}
    </section>
  );
}
