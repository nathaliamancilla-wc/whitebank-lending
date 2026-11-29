'use client';

import Link from 'next/link';
import { Person } from '@/components/ui/avatar';
import { DataTable } from '@/components/ui/data-table';
import { Ref } from '@/components/ui/format';
import { StatusPill } from '@/components/ui/pill';
import type { CaseListItem } from '@/lib/cases';
import { formatPesos } from '@/lib/money';
import { STATUS_TONE } from '@/lib/status-tone';

/** The officer's applications as a sortable, filterable table (rows newest first, as the API returns them). */
export function ApplicationsTable({ items, created }: { items: CaseListItem[]; created: Record<string, string> }) {
  return (
    <DataTable
      rows={items}
      rowKey={(r) => r.id}
      rowTestId="application-row"
      caption="My applications"
      chips={[
        { key: 'progress', label: 'In progress', test: (r) => STATUS_TONE[r.status] === 'info' || STATUS_TONE[r.status] === 'warn' },
        { key: 'ok', label: 'Approved or booked', test: (r) => STATUS_TONE[r.status] === 'ok' },
        { key: 'bad', label: 'Declined or failed', test: (r) => STATUS_TONE[r.status] === 'bad' },
      ]}
      search={{ placeholder: 'Filter by applicant or reference', text: (r) => `${r.applicantName} ${r.reference}` }}
      empty={null}
      columns={[
        {
          key: 'ref',
          header: 'Reference',
          cell: (r) => (
            <Link href={`/cases/${r.id}`} className="font-semibold text-ink-800 underline decoration-slate-300 underline-offset-4 hover:decoration-gold-500">
              <Ref>{r.reference}</Ref>
            </Link>
          ),
          sortValue: (r) => r.reference,
        },
        { key: 'applicant', header: 'Applicant', cell: (r) => <Person name={r.applicantName} />, sortValue: (r) => r.applicantName },
        { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <span className="font-semibold tabular-nums text-ink-800">{formatPesos(r.amountCentavos)}</span>, sortValue: (r) => r.amountCentavos },
        { key: 'tenor', header: 'Tenor', align: 'right', cell: (r) => `${r.tenorMonths} months`, sortValue: (r) => r.tenorMonths },
        { key: 'status', header: 'Status', cell: (r) => <StatusPill status={r.status} /> },
        { key: 'created', header: 'Created', cell: (r) => <span className="whitespace-nowrap text-xs text-slate-500">{created[r.id]}</span>, sortValue: (r) => r.createdAt },
      ]}
    />
  );
}
