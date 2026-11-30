import { Signature } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Callout } from '@/components/ui/callout';
import { Facts } from '@/components/ui/format';
import { StatGrid } from '@/components/ui/stat-grid';
import { type CaseView, formatMonthlyRate, SIMULATED_BORROWER_LABEL } from '@/lib/cases';
import { formatDateTime } from '@/lib/format';
import { formatPesos } from '@/lib/money';
import type { StaffUser } from '@/lib/session';
import { ActionButton } from './action-button';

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
    <Card id="offer" title="Offer" tag="Terms offered to the borrower">
      <div className="flex flex-col gap-4 text-[13.5px]" data-testid="offer">
        <StatGrid
          label="Offer figures"
          data-testid="offer-figures"
          items={[
            { label: 'Amount', value: formatPesos(o.amountCentavos) },
            { label: 'Tenor', value: `${o.tenorMonths} months` },
            { label: 'Interest', value: formatPesos(o.interestCentavos) },
            { label: 'Total repayable', value: formatPesos(o.totalRepayableCentavos) },
            // The estimate (A-86); an API without it shows the four figures above (A-80).
            ...(o.monthlyInstallmentCentavos !== undefined
              ? [
                  {
                    label: 'Est. monthly installment',
                    value: formatPesos(o.monthlyInstallmentCentavos),
                    sub:
                      o.lastInstallmentCentavos !== undefined && o.lastInstallmentCentavos !== o.monthlyInstallmentCentavos
                        ? `last installment ${formatPesos(o.lastInstallmentCentavos)}`
                        : undefined,
                  },
                ]
              : []),
          ]}
        />
        <Facts rows={[['Rate', `${formatMonthlyRate(o.monthlyRateBp)} add-on (grade ${o.grade})`]]} />
        {o.acceptance && (
          <div data-testid="offer-acceptance">
            <Callout tone="ok" icon={Signature} title="Accepted and e-signed by the borrower (simulated).">
              Envelope <span className="font-mono text-ink-800">{o.acceptance.envelopeId}</span>, {formatDateTime(o.acceptance.signedAt)}, recorded by {o.acceptance.recordedBy.displayName}.
            </Callout>
          </div>
        )}
        {c.status === 'OFFER_DECLINED' && <Callout tone="bad">The borrower declined this offer. The case is closed.</Callout>}
        {canAnswer && (
          <div className="flex flex-col gap-3 rounded-field border-[1.5px] border-dashed border-blue-100 bg-blue-050 p-4" data-testid="borrower-panel">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-blue-700" data-testid="simulated-borrower-label">
              {SIMULATED_BORROWER_LABEL}
            </p>
            <p className="text-slate-600">Record the borrower’s answer to this offer. There is no borrower app in this demo.</p>
            <div className="flex flex-wrap gap-3">
              <ActionButton
                caseId={c.id}
                action="offer/acceptance"
                label="Accept offer and e-sign"
                title="Record acceptance and e-signature?"
                description={<p>The simulated borrower accepts and e-signs: {terms}. The case moves to Signed. This cannot be undone.</p>}
                success="Offer accepted and e-signed. The case is ready for booking."
              />
              <ActionButton
                caseId={c.id}
                action="offer/decline"
                label="Decline offer"
                variant="secondary"
                title="Record that the borrower declined?"
                description={<p>The simulated borrower declines: {terms}. The case closes. This cannot be undone.</p>}
                success="The borrower’s decline is recorded. The case is closed."
              />
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
