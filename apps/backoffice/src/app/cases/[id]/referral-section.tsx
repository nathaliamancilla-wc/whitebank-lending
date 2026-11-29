import { Card } from '@/components/ui/card';
import { Callout } from '@/components/ui/callout';
import { approvalBlockFor, type CaseView, recommendationTerms } from '@/lib/cases';
import { formatDateTime } from '@/lib/format';
import { formatPesos } from '@/lib/money';
import type { StaffUser } from '@/lib/session';
import { ActionButton } from './action-button';
import { ApprovalActions } from './approval-actions';
import { RecommendationForm } from './recommendation-form';

/**
 * "Referral review" (referral-approval spec, V1): why the case was referred,
 * the automated recommendation, the officer's recommendation and the
 * approver's decision; the recommendation form for the creating officer on a
 * Referred case, and Approve / Decline for approvers on a Pending approval
 * case. Hiding actions is a convenience; the API decides (ADR-002 R8).
 */
export function ReferralSection({ loanCase: c, viewer }: { loanCase: CaseView; viewer: StaffUser }) {
  const r = c.referral;
  if (!r) return null;
  const auto = r.automatedRecommendation;
  const canRecommend = c.status === 'REFERRED' && viewer.role === 'LOAN_OFFICER' && viewer.id === c.createdBy.id;
  const canDecide = c.status === 'PENDING_APPROVAL' && viewer.role === 'APPROVER' && r.recommendation !== null;
  const canDecideAgain = canRecommend && r.canDecideAgain;

  return (
    <Card id="referral" title="Referral review" tag="Human review of the automated decision">
      <div className="flex flex-col gap-4 text-[13.5px]" data-testid="referral">
        <div className="rounded-field border border-gold-200 bg-gold-050 px-4 py-3">
          <h3 className="text-[13px] font-bold text-ink-800">Why it was referred</h3>
          <ul className="mt-1.5 flex flex-col gap-1" aria-label="Referral triggers">
            {(c.decision?.reasons ?? []).map((x) => (
              <li key={x.code} className="flex items-start gap-2 text-ink-800">
                <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold-500" />
                <span data-testid="referral-trigger">{x.label}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-slate-600" data-testid="automated-recommendation">
          <span className="font-semibold text-ink-800">Automated recommendation:</span> Approve as requested: {formatPesos(auto.amountCentavos)} for {auto.tenorMonths} months
        </p>
        {canDecideAgain && (
          <div className="flex flex-col gap-3" data-testid="decide-again">
            <Callout tone="warn">
              A provider was unavailable when this case was decided. Once it is back, decide the case again: a new decision is stored and the first
              one is kept. You can also recommend decline.
            </Callout>
            <ActionButton
              caseId={c.id}
              action="decision/rerun"
              label="Decide again"
              title="Decide this case again?"
              description={
                <p>
                  The rules and the scorecard decide this application again from new bureau, KYC/AML and core banking answers. The first decision stays
                  on record. If a provider is still unavailable, the case stays referred.
                </p>
              }
              success="Decided again. The case shows its new decision."
            />
          </div>
        )}
        {!r.approvableGrade && (
          <div data-testid="decline-only">
            <Callout tone="warn">This case has no approvable grade (A–C), so it can only be declined.</Callout>
          </div>
        )}
        {r.recommendation && (
          <div className="rounded-field bg-slate-050 px-4 py-3" data-testid="recommendation">
            <p className="text-ink-800">
              <span className="font-semibold">Recommendation:</span> {recommendationTerms(r.recommendation)}, by {r.recommendation.recommendedBy.displayName},{' '}
              {formatDateTime(r.recommendation.recommendedAt)}.
            </p>
            {r.recommendation.overrideReason && (
              <p className="mt-1 text-slate-600">
                Override reason: {r.recommendation.overrideReason.label}. Rationale: “{r.recommendation.rationale}”
              </p>
            )}
          </div>
        )}
        {r.decision && (
          <div data-testid="referral-decision">
            <Callout tone={r.decision.outcome === 'APPROVED' ? 'ok' : 'bad'}>
              {r.decision.outcome === 'APPROVED'
                ? `Approved by ${r.decision.decidedBy.displayName}, ${formatDateTime(r.decision.decidedAt)}.`
                : `Declined by ${r.decision.decidedBy.displayName}, ${formatDateTime(r.decision.decidedAt)}${r.decision.reasonLabel ? ` (${r.decision.reasonLabel})` : ''}: “${r.decision.reason}”.`}
            </Callout>
          </div>
        )}
        {canRecommend && <RecommendationForm caseId={c.id} requested={auto} approvableGrade={r.approvableGrade} />}
        {canDecide && r.recommendation && (
          <ApprovalActions
            caseId={c.id}
            terms={recommendationTerms(r.recommendation)}
            block={approvalBlockFor(viewer, r.recommendation, c.decision?.grade ?? null)}
            authorityCentavos={viewer.authorityCentavos}
          />
        )}
      </div>
    </Card>
  );
}
