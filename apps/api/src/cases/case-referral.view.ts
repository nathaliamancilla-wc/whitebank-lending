import type { EntityManager } from 'typeorm';
import type { DecisionRecord } from '../decision/decision-record.entity';
import type { Grade } from '../decision/scorecard-v1';
import { isApprovableGrade } from '../referrals/approval-rule';
import { DECLINE_REASON_LABELS, type DeclineReasonCode } from '../referrals/decline-reasons';
import { OVERRIDE_REASON_LABELS, type OverrideReasonCode, type RecommendationKind } from '../referrals/override-reasons';
import { Recommendation } from '../referrals/recommendation.entity';
import { ReferralDecision } from '../referrals/referral-decision.entity';
import type { StaffUser } from '../users/staff-user.entity';
import { canDecideAgain } from './case-decision.service';
import type { LoanCase } from './loan-case.entity';

type Person = { id: string; displayName: string };

/**
 * The referral part of a case (referral-approval "A referred case shows what
 * the reviewer needs", add-referral-approval design D8). Null unless the
 * case's latest decision referred it. Money in integer centavos (ADR-001 R1).
 * The rationale and reason are free text for staff; they are never logged.
 */
export interface ReferralView {
  /** The engine's recommendation for every referred case: approve the requested terms (A-08). */
  automatedRecommendation: {
    kind: 'APPROVE_AS_REQUESTED';
    amountCentavos: number;
    tenorMonths: number;
  };
  /** Whether the decision's grade is A–C; otherwise the case can only be declined (A-45). */
  approvableGrade: boolean;
  /** Whether the creating officer may decide this outage referral again (X3, A-79); the API checks it again. */
  canDecideAgain: boolean;
  recommendation: {
    kind: RecommendationKind;
    amountCentavos: number | null;
    tenorMonths: number | null;
    overrideReason: { code: OverrideReasonCode; label: string } | null;
    rationale: string | null;
    recommendedBy: Person;
    recommendedAt: string;
  } | null;
  decision: {
    outcome: 'APPROVED' | 'DECLINED';
    amountCentavos: number | null;
    tenorMonths: number | null;
    grade: Grade | null;
    reason: string | null;
    /** A decline's reason code and label (A-72); null for approvals and older declines. */
    reasonCode: DeclineReasonCode | null;
    reasonLabel: string | null;
    decidedBy: Person;
    decidedAt: string;
  } | null;
}

const person = (u: StaffUser | undefined): Person => {
  if (!u) throw new Error('Referral view needs its staff users loaded.');
  return { id: u.id, displayName: u.displayName };
};

/** The referral part of a case view (design D8), or null unless the latest decision referred it. */
export async function loadReferralPart(m: EntityManager, c: LoanCase, decision: DecisionRecord | null): Promise<ReferralView | null> {
  if (!decision || decision.outcome !== 'REFERRED') return null;
  const rec = await m.findOne(Recommendation, {
    where: { caseId: c.id },
    relations: { recommender: true },
  });
  const dec = await m.findOne(ReferralDecision, {
    where: { caseId: c.id },
    relations: { decider: true },
  });
  return {
    automatedRecommendation: {
      kind: 'APPROVE_AS_REQUESTED',
      amountCentavos: c.amountCentavos,
      tenorMonths: c.tenorMonths,
    },
    approvableGrade: isApprovableGrade(decision.grade),
    canDecideAgain: canDecideAgain(c.status, decision.reasonCodes, rec !== null),
    recommendation: rec
      ? {
          kind: rec.kind,
          amountCentavos: rec.amountCentavos,
          tenorMonths: rec.tenorMonths,
          overrideReason: rec.overrideReason
            ? {
                code: rec.overrideReason,
                label: OVERRIDE_REASON_LABELS[rec.overrideReason],
              }
            : null,
          rationale: rec.rationale,
          recommendedBy: person(rec.recommender),
          recommendedAt: rec.recommendedAt.toISOString(),
        }
      : null,
    decision: dec
      ? {
          outcome: dec.outcome,
          amountCentavos: dec.amountCentavos,
          tenorMonths: dec.tenorMonths,
          grade: dec.grade,
          reason: dec.reason,
          reasonCode: dec.reasonCode,
          reasonLabel: dec.reasonCode ? DECLINE_REASON_LABELS[dec.reasonCode] : null,
          decidedBy: person(dec.decider),
          decidedAt: dec.decidedAt.toISOString(),
        }
      : null,
  };
}
