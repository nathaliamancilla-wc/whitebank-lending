import { type CaseView, formatMonthlyRate, SIMULATED_CORE_LABEL } from '@/lib/cases';
import { formatPesos } from '@/lib/money';

/** The loan account, its schedule and the disbursement, as the simulated services returned them (U3). */
export function LoanAccountSection({ loanCase: c }: { loanCase: CaseView }) {
  const a = c.loanAccount;
  if (!a) return null;
  return (
    <section>
      <h2 className="text-lg font-semibold">Loan account</h2>
      <div className="mt-2 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm" data-testid="loan-account">
        <p className="text-xs text-amber-800" data-testid="simulated-core-label">
          {SIMULATED_CORE_LABEL}
        </p>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-[max-content_1fr]">
          <dt className="text-slate-500">Account number</dt>
          <dd className="font-mono" data-testid="account-number">
            {a.accountNumber}
          </dd>
          <dt className="text-slate-500">Booked on</dt>
          <dd>{a.bookingDate}</dd>
          <dt className="text-slate-500">Principal</dt>
          <dd className="tabular-nums">{formatPesos(a.principalCentavos)}</dd>
          <dt className="text-slate-500">Interest</dt>
          <dd className="tabular-nums">
            {formatPesos(a.interestCentavos)} ({formatMonthlyRate(a.monthlyRateBp)}, {a.tenorMonths} months)
          </dd>
          <dt className="text-slate-500">Total repayable</dt>
          <dd className="tabular-nums font-medium">{formatPesos(a.totalCentavos)}</dd>
          <dt className="text-slate-500">Disbursement</dt>
          <dd data-testid="disbursement">
            {c.disbursement ? (
              <>
                {formatPesos(c.disbursement.amountCentavos)} paid, reference <span className="font-mono">{c.disbursement.reference}</span>
              </>
            ) : (
              'Not disbursed yet'
            )}
          </dd>
        </dl>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <caption className="text-left text-slate-500">Repayment schedule (the last installment absorbs rounding)</caption>
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="px-2 py-1 font-medium">#</th>
                <th className="px-2 py-1 font-medium">Due</th>
                <th className="px-2 py-1 text-right font-medium">Principal</th>
                <th className="px-2 py-1 text-right font-medium">Interest</th>
                <th className="px-2 py-1 text-right font-medium">Installment</th>
              </tr>
            </thead>
            <tbody>
              {a.schedule.map((r) => (
                <tr key={r.installmentNumber} className="border-b border-slate-100 last:border-0" data-testid="schedule-row">
                  <td className="px-2 py-1">{r.installmentNumber}</td>
                  <td className="px-2 py-1">{r.dueDate}</td>
                  <td className="px-2 py-1 text-right">{formatPesos(r.principalCentavos)}</td>
                  <td className="px-2 py-1 text-right">{formatPesos(r.interestCentavos)}</td>
                  <td className="px-2 py-1 text-right">{formatPesos(r.totalCentavos)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="font-medium">
              <tr>
                <td className="px-2 py-1" colSpan={2}>
                  Total
                </td>
                <td className="px-2 py-1 text-right">{formatPesos(a.principalCentavos)}</td>
                <td className="px-2 py-1 text-right">{formatPesos(a.interestCentavos)}</td>
                <td className="px-2 py-1 text-right">{formatPesos(a.totalCentavos)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </section>
  );
}
