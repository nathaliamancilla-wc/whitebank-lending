import Link from 'next/link';
import { type CaseListItem, STATUS_LABEL } from '@/lib/cases';
import { formatPesos } from '@/lib/money';

/** The officer's own cases, newest first, as the API returns them. */
export function MyApplications({ items }: { items: CaseListItem[] }) {
  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">My applications</h1>
        <Link href="/cases/new" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700">
          New application
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-slate-600">
          No applications yet
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">Reference</th>
                <th className="px-4 py-2 font-medium">Applicant</th>
                <th className="px-4 py-2 text-right font-medium">Amount</th>
                <th className="px-4 py-2 text-right font-medium">Tenor</th>
                <th className="px-4 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id} className="border-b border-slate-100 last:border-0" data-testid="application-row">
                  <td className="px-4 py-2">
                    <Link href={`/cases/${c.id}`} className="font-mono text-slate-900 underline">
                      {c.reference}
                    </Link>
                  </td>
                  <td className="px-4 py-2">{c.applicantName}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatPesos(c.amountCentavos)}</td>
                  <td className="px-4 py-2 text-right">{c.tenorMonths} months</td>
                  <td className="px-4 py-2">{STATUS_LABEL[c.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
