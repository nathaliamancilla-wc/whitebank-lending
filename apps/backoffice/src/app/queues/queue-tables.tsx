'use client';

import Link from 'next/link';
import { Inbox } from 'lucide-react';
import { Ref } from '@/components/ui/format';
import { DataTable, type FilterChip } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { GradeBadge } from '@/components/ui/grade-badge';
import { Pill, StatusPill } from '@/components/ui/pill';
import { APPROVAL_BLOCK_FLAG, type ApprovalQueueItem, type BookingQueueItem, recommendationTerms, type ReferralQueueItem } from '@/lib/cases';
import { formatPesos } from '@/lib/money';

/**
 * The queue tables (refresh-backoffice-ui design D8). Client components so the
 * table can sort and filter; the rows come from the server page as plain data,
 * with each row's "waiting" text already worked out there.
 */
type Waiting = Record<string, string>;

/** Short chip names for the referral reason codes; unknown codes show their API label. */
const REASON_CHIP: Record<string, string> = {
  SCORE_GREY_ZONE: 'Grey zone',
  THIN_FILE: 'Thin file',
  NO_BUREAU_FILE: 'No bureau file',
  DTI_ABOVE_40: 'DTI above 40%',
  AMOUNT_ABOVE_AUTO_LIMIT: 'Above auto-approval limit',
  BUREAU_UNAVAILABLE: 'Bureau unavailable',
  AML_UNAVAILABLE: 'KYC/AML unavailable',
  CORE_UNAVAILABLE: 'Core unavailable',
};

function RefLink({ id, reference }: { id: string; reference: string }) {
  return (
    <Link href={`/cases/${id}`} className="font-semibold text-ink-800 underline decoration-slate-300 underline-offset-4 hover:decoration-gold-500">
      <Ref>{reference}</Ref>
    </Link>
  );
}

function Amount({ centavos, tenor }: { centavos: number; tenor: number }) {
  return (
    <span className="flex flex-col items-end">
      <span className="font-semibold tabular-nums text-ink-800">{formatPesos(centavos)}</span>
      <span className="text-xs text-slate-500">{tenor} months</span>
    </span>
  );
}

function WaitingCell({ text }: { text: string | undefined }) {
  return <span className="whitespace-nowrap font-mono text-xs text-slate-500">{text ?? '—'}</span>;
}

const emptyQueue = <EmptyState icon={Inbox} title="No cases in this queue yet" />;

export function ReferralTable({ items, waiting }: { items: ReferralQueueItem[]; waiting: Waiting }) {
  const codes = [...new Map(items.flatMap((i) => i.reasons).map((r) => [r.code, r])).values()];
  const chips: FilterChip<ReferralQueueItem>[] = codes.map((r) => ({
    key: r.code,
    label: REASON_CHIP[r.code] ?? r.label,
    test: (i) => i.reasons.some((x) => x.code === r.code),
  }));
  return (
    <DataTable
      rows={items}
      rowKey={(r) => r.id}
      rowTestId="queue-row"
      caption="Referred cases"
      chips={chips.length > 1 ? chips : undefined}
      search={{ placeholder: 'Filter by applicant or reference', text: (r) => `${r.applicantName} ${r.reference}` }}
      empty={emptyQueue}
      columns={[
        { key: 'ref', header: 'Reference', cell: (r) => <RefLink id={r.id} reference={r.reference} />, sortValue: (r) => r.reference },
        { key: 'applicant', header: 'Applicant', cell: (r) => <span className="font-medium text-ink-800">{r.applicantName}</span>, sortValue: (r) => r.applicantName },
        { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <Amount centavos={r.amountCentavos} tenor={r.tenorMonths} />, sortValue: (r) => r.amountCentavos },
        {
          key: 'reasons',
          header: 'Why it was referred',
          cell: (r) => (
            <ul className="flex flex-col gap-0.5 text-xs text-slate-600">
              {r.reasons.map((x) => (
                <li key={x.code} className="flex gap-1.5">
                  <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-500" />
                  {x.label}
                </li>
              ))}
            </ul>
          ),
          className: 'max-w-[360px]',
        },
        { key: 'waiting', header: 'Waiting', cell: (r) => <WaitingCell text={waiting[r.id]} />, sortValue: (r) => -new Date(r.decidedAt).getTime() },
      ]}
    />
  );
}

export function ApprovalTable({ items, waiting }: { items: ApprovalQueueItem[]; waiting: Waiting }) {
  return (
    <DataTable
      rows={items}
      rowKey={(r) => r.id}
      rowTestId="queue-row"
      caption="Cases awaiting approval"
      chips={[
        { key: 'approvable', label: 'Within your authority', test: (r) => r.approvable },
        { key: 'blocked', label: 'Not approvable by you', test: (r) => !r.approvable },
        { key: 'decline', label: 'Decline recommended', test: (r) => r.recommendation.kind === 'DECLINE' },
      ]}
      search={{ placeholder: 'Filter by applicant or reference', text: (r) => `${r.applicantName} ${r.reference}` }}
      empty={emptyQueue}
      columns={[
        { key: 'ref', header: 'Reference', cell: (r) => <RefLink id={r.id} reference={r.reference} />, sortValue: (r) => r.reference },
        { key: 'applicant', header: 'Applicant', cell: (r) => <span className="font-medium text-ink-800">{r.applicantName}</span>, sortValue: (r) => r.applicantName },
        {
          key: 'amount',
          header: 'Amount',
          align: 'right',
          cell: (r) => (
            <span className="font-semibold tabular-nums text-ink-800">
              {formatPesos(r.recommendation.amountCentavos ?? r.requested.amountCentavos)}, {r.recommendation.tenorMonths ?? r.requested.tenorMonths} months
            </span>
          ),
          sortValue: (r) => r.recommendation.amountCentavos ?? r.requested.amountCentavos,
        },
        {
          key: 'recommendation',
          header: 'Recommendation',
          cell: (r) => (
            <span className="flex flex-col text-xs">
              <span className="font-semibold text-ink-800">
                {recommendationTerms(r.recommendation)}
                {r.recommendation.overrideReason ? ` (${r.recommendation.overrideReason.label})` : ''}
              </span>
              <span className="text-slate-500">recommended by {r.recommendation.recommendedBy.displayName}</span>
            </span>
          ),
          className: 'max-w-[320px]',
        },
        {
          key: 'grade',
          header: 'Grade',
          cell: (r) => (
            <span className="flex items-center gap-2">
              <GradeBadge grade={r.grade} size="sm" />
              <span className="text-xs text-slate-500 tabular-nums">{r.score !== null ? `score ${r.score}` : 'not scored'}</span>
            </span>
          ),
          sortValue: (r) => r.score ?? 0,
        },
        {
          key: 'authority',
          header: 'Your authority',
          cell: (r) =>
            r.notApprovableReason ? (
              <span data-testid="approval-flag">
                <Pill tone={r.notApprovableReason === 'ABOVE_AUTHORITY' || r.notApprovableReason === 'GRADE_NOT_ALLOWED' ? 'bad' : 'warn'}>{APPROVAL_BLOCK_FLAG[r.notApprovableReason]}</Pill>
              </span>
            ) : (
              <Pill tone="ok">Within your authority</Pill>
            ),
        },
        { key: 'waiting', header: 'Waiting', cell: (r) => <WaitingCell text={waiting[r.id]} />, sortValue: (r) => -new Date(r.recommendation.recommendedAt).getTime() },
      ]}
    />
  );
}

export function BookingStageTable({ items, waiting, title }: { items: BookingQueueItem[]; waiting: Waiting; title: string }) {
  return (
    <DataTable
      rows={items}
      rowKey={(r) => r.id}
      rowTestId="queue-row"
      caption={title}
      empty={<p className="px-5 py-6 text-[13px] text-slate-500">No cases at this stage.</p>}
      columns={[
        { key: 'ref', header: 'Reference', cell: (r) => <RefLink id={r.id} reference={r.reference} />, sortValue: (r) => r.reference },
        {
          key: 'applicant',
          header: 'Applicant',
          cell: (r) => (
            <span className="flex flex-col">
              <span className="font-medium text-ink-800">{r.applicantName}</span>
              {r.preparedBy && <span className="text-xs text-slate-500">Prepared by {r.preparedBy.displayName}</span>}
            </span>
          ),
          sortValue: (r) => r.applicantName,
        },
        { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <Amount centavos={r.amountCentavos} tenor={r.tenorMonths} />, sortValue: (r) => r.amountCentavos },
        { key: 'status', header: 'Status', cell: (r) => <StatusPill status={r.status} /> },
        { key: 'waiting', header: 'Waiting', cell: (r) => <WaitingCell text={waiting[r.id]} />, sortValue: (r) => -new Date(r.updatedAt).getTime() },
      ]}
    />
  );
}
