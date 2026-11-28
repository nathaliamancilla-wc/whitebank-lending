import { type CaseView, STATUS_LABEL, SYNTHETIC_LABEL } from '@/lib/cases';
import { formatPesos } from '@/lib/money';
import { ROLE_LABEL } from '@/lib/session';

/** Shown in Philippine time, the bank's time zone. */
function formatTime(iso: string): string {
  return new Date(iso).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });
}

/** A case as the API returns it: details and its history, oldest first. */
export function CaseDetail({ loanCase: c }: { loanCase: CaseView }) {
  const rows: [string, string][] = [
    ['Applicant', `${c.applicant.fullName} (born ${c.applicant.birthDate})`],
    ['Amount', formatPesos(c.amountCentavos)],
    ['Tenor', `${c.tenorMonths} months`],
    ['Declared monthly income', formatPesos(c.declaredMonthlyIncomeCentavos)],
    ['Product', `Personal loan ${c.productCode} (${c.productConfigVersion})`],
    ['Created by', `${c.createdBy.displayName}, ${formatTime(c.createdAt)}`],
  ];
  return (
    <article className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="font-mono text-2xl font-bold" data-testid="case-reference">
          {c.reference}
        </h1>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold" data-testid="case-status">
          {STATUS_LABEL[c.status]}
        </span>
      </div>
      <p className="text-xs text-amber-800" data-testid="synthetic-label">
        {SYNTHETIC_LABEL}
      </p>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-[max-content_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-slate-500">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <section>
        <h2 className="text-lg font-semibold">History</h2>
        <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">When</th>
                <th className="px-4 py-2 font-medium">Who</th>
                <th className="px-4 py-2 font-medium">Action</th>
                <th className="px-4 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {c.history.map((h, i) => (
                <tr key={i} className="border-b border-slate-100 last:border-0" data-testid="history-row">
                  <td className="px-4 py-2">{formatTime(h.occurredAt)}</td>
                  <td className="px-4 py-2">
                    {h.actor.displayName} <span className="text-slate-500">({ROLE_LABEL[h.actor.role]})</span>
                  </td>
                  <td className="px-4 py-2 font-mono text-xs">{h.action}</td>
                  <td className="px-4 py-2">
                    {h.fromStatus ? `${STATUS_LABEL[h.fromStatus]} → ` : ''}
                    {STATUS_LABEL[h.toStatus]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </article>
  );
}
