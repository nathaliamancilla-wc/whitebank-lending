import { type CaseView, formatMonthlyRate, SIMULATED_BORROWER_LABEL } from '@/lib/cases';
import { formatPesos } from '@/lib/money';
import type { StaffUser } from '@/lib/session';
import { ActionButton } from './action-button';

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * The offer of an approved case and, for its creating officer while Approved,
 * the "Simulated borrower action" panel (loan-offers spec, A-01, A-42). Hiding
 * the buttons from others is a convenience: the API refuses them anyway.
 */
export function OfferSection({ loanCase: c, viewer }: { loanCase: CaseView; viewer: StaffUser }) {
  if (!c.offer) return null;
  const o = c.offer;
  const terms = `${formatPesos(o.amountCentavos)} for ${o.tenorMonths} months at ${formatMonthlyRate(o.monthlyRateBp)} (grade ${o.grade}): interest ${formatPesos(o.interestCentavos)}, total ${formatPesos(o.totalRepayableCentavos)}`;
  const canAnswer = c.status === 'APPROVED' && viewer.role === 'LOAN_OFFICER' && viewer.id === c.createdBy.id;

  return (
    <section>
      <h2 className="text-lg font-semibold">Offer</h2>
      <div className="mt-2 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm" data-testid="offer">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-[max-content_1fr]">
          <dt className="text-slate-500">Amount</dt>
          <dd className="font-medium tabular-nums">{formatPesos(o.amountCentavos)}</dd>
          <dt className="text-slate-500">Tenor</dt>
          <dd className="font-medium">{o.tenorMonths} months</dd>
          <dt className="text-slate-500">Rate</dt>
          <dd className="font-medium">
            {formatMonthlyRate(o.monthlyRateBp)} add-on (grade {o.grade})
          </dd>
          <dt className="text-slate-500">Interest</dt>
          <dd className="font-medium tabular-nums">{formatPesos(o.interestCentavos)}</dd>
          <dt className="text-slate-500">Total repayable</dt>
          <dd className="font-medium tabular-nums">{formatPesos(o.totalRepayableCentavos)}</dd>
        </dl>
        {o.acceptance && (
          <p data-testid="offer-acceptance">
            Accepted and e-signed by the borrower <span className="text-amber-800">(simulated)</span>: envelope{' '}
            <span className="font-mono">{o.acceptance.envelopeId}</span>, {formatTime(o.acceptance.signedAt)}, recorded by {o.acceptance.recordedBy.displayName}.
          </p>
        )}
        {c.status === 'OFFER_DECLINED' && <p>The borrower declined this offer. The case is closed.</p>}
        {canAnswer && (
          <div className="flex flex-col gap-3 rounded-lg border border-dashed border-amber-400 bg-amber-50 p-3" data-testid="borrower-panel">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800" data-testid="simulated-borrower-label">
              {SIMULATED_BORROWER_LABEL}
            </p>
            <p className="text-slate-700">Record the borrower’s answer to this offer. There is no borrower app in this demo.</p>
            <div className="flex flex-wrap gap-3">
              <ActionButton
                caseId={c.id}
                action="offer/acceptance"
                label="Accept offer and e-sign"
                title="Record acceptance and e-signature?"
                description={<p>The simulated borrower accepts and e-signs: {terms}. The case moves to Signed.</p>}
              />
              <ActionButton
                caseId={c.id}
                action="offer/decline"
                label="Decline offer"
                variant="secondary"
                title="Record that the borrower declined?"
                description={<p>The simulated borrower declines: {terms}. The case closes and cannot be reopened.</p>}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
