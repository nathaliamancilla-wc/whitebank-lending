import { approvalBlockFor, type CaseView, recommendationTerms } from '@/lib/cases';
import { formatPesos } from '@/lib/money';
import type { StaffUser } from '@/lib/session';
import { ApprovalActions } from './approval-actions';
import { RecommendationForm } from './recommendation-form';

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });
}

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

  return (
    <section>
      <h2 className="text-lg font-semibold">Referral review</h2>
      <div className="mt-2 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm" data-testid="referral">
        <div>
          <h3 className="font-medium">Why it was referred</h3>
          <ul className="list-disc pl-5" aria-label="Referral triggers">
            {(c.decision?.reasons ?? []).map((x) => (
              <li key={x.code} data-testid="referral-trigger">
                {x.label}
              </li>
            ))}
          </ul>
        </div>
        <p data-testid="automated-recommendation">
          Automated recommendation: Approve as requested: {formatPesos(auto.amountCentavos)} for {auto.tenorMonths} months
        </p>
        {!r.approvableGrade && (
          <p className="text-amber-800" data-testid="decline-only">
            This case has no approvable grade (A–C), so it can only be declined.
          </p>
        )}
        {r.recommendation && (
          <div data-testid="recommendation">
            <p>
              <span className="font-medium">Recommendation:</span> {recommendationTerms(r.recommendation)}, by {r.recommendation.recommendedBy.displayName},{' '}
              {formatTime(r.recommendation.recommendedAt)}.
            </p>
            {r.recommendation.overrideReason && (
              <p>
                Override reason: {r.recommendation.overrideReason.label}. Rationale: “{r.recommendation.rationale}”
              </p>
            )}
          </div>
        )}
        {r.decision && (
          <p data-testid="referral-decision">
            {r.decision.outcome === 'APPROVED'
              ? `Approved by ${r.decision.decidedBy.displayName}, ${formatTime(r.decision.decidedAt)}.`
              : `Declined by ${r.decision.decidedBy.displayName}, ${formatTime(r.decision.decidedAt)}: “${r.decision.reason}”.`}
          </p>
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
    </section>
  );
}
