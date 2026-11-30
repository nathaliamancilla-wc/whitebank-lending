import { Card } from '@/components/ui/card';
import { Facts } from '@/components/ui/format';
import { Pill } from '@/components/ui/pill';
import { StatGrid } from '@/components/ui/stat-grid';
import { type CaseView, formatMonthlyRate, SIMULATED_CORE_LABEL } from '@/lib/cases';
import { formatPesos } from '@/lib/money';

/** The loan account, its schedule and the disbursement, as the simulated services returned them (U3). */
export function LoanAccountSection({ loanCase: c }: { loanCase: CaseView }) {
  const a = c.loanAccount;
  if (!a) return null;
  return (
    <Card id="loan" title="Loan account" tag={<span data-testid="simulated-core-label">{SIMULATED_CORE_LABEL}</span>}>
      <div className="flex flex-col gap-4 text-[13.5px]" data-testid="loan-account">
        <StatGrid
          label="Loan figures"
          items={[
            { label: 'Principal', value: formatPesos(a.principalCentavos) },
            { label: 'Interest', value: formatPesos(a.interestCentavos) },
            { label: 'Total repayable', value: formatPesos(a.totalCentavos) },
            { label: 'Tenor', value: `${a.tenorMonths} months` },
          ]}
        />
        <Facts
          rows={[
            [
              'Account number',
              <span key="n" className="font-mono" data-testid="account-number">
                {a.accountNumber}
              </span>,
            ],
            ['Booked on', a.bookingDate],
            ['Rate', `${formatMonthlyRate(a.monthlyRateBp)} add-on`],
            [
              'Disbursement',
              <span key="d" data-testid="disbursement" className="flex flex-wrap items-center gap-2">
                {c.disbursement ? (
                  <>
                    <Pill tone="ok">Paid</Pill>
                    {formatPesos(c.disbursement.amountCentavos)} paid, reference <span className="font-mono">{c.disbursement.reference}</span>
                  </>
                ) : (
                  <Pill tone="bad">Not disbursed yet</Pill>
                )}
              </span>,
            ],
          ]}
        />
        <div className="overflow-x-auto rounded-field border border-ink-800/8">
          <table className="w-full text-left text-[13px] tabular-nums">
            <caption className="px-3 py-2 text-left text-xs text-slate-500">Repayment schedule (the last installment absorbs rounding)</caption>
            <thead className="bg-slate-050 text-[11px] uppercase tracking-[0.07em] text-slate-500">
              <tr>
                <th className="px-3 py-2 font-bold">#</th>
                <th className="px-3 py-2 font-bold">Due</th>
                <th className="px-3 py-2 text-right font-bold">Principal</th>
                <th className="px-3 py-2 text-right font-bold">Interest</th>
                <th className="px-3 py-2 text-right font-bold">Installment</th>
              </tr>
            </thead>
            <tbody>
              {a.schedule.map((r) => (
                <tr key={r.installmentNumber} className="border-t border-ink-800/6" data-testid="schedule-row">
                  <td className="px-3 py-1.5 text-slate-500">{r.installmentNumber}</td>
                  <td className="px-3 py-1.5">{r.dueDate}</td>
                  <td className="px-3 py-1.5 text-right">{formatPesos(r.principalCentavos)}</td>
                  <td className="px-3 py-1.5 text-right">{formatPesos(r.interestCentavos)}</td>
                  <td className="px-3 py-1.5 text-right font-semibold text-ink-800">{formatPesos(r.totalCentavos)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-ink-800/12 font-bold text-ink-800">
              <tr>
                <td className="px-3 py-2" colSpan={2}>
                  Total
                </td>
                <td className="px-3 py-2 text-right">{formatPesos(a.principalCentavos)}</td>
                <td className="px-3 py-2 text-right">{formatPesos(a.interestCentavos)}</td>
                <td className="px-3 py-2 text-right">{formatPesos(a.totalCentavos)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </Card>
  );
}
