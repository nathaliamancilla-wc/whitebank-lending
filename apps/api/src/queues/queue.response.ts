import type { CaseStatus } from '../cases/case-status';
import type { ReasonCode } from '../decision/reason-codes';
import type { Grade } from '../decision/scorecard-v1';
import type { ApprovalBlock } from '../referrals/approval-rule';
import type { OverrideReasonCode, RecommendationKind } from '../referrals/override-reasons';

/** A referred case as the referrals queue lists it (work-queues spec). Money in integer centavos. */
export interface ReferralQueueItem {
  id: string;
  reference: string;
  applicantName: string;
  amountCentavos: number;
  tenorMonths: number;
  reasons: { code: ReasonCode; label: string }[];
  decidedAt: string;
}

/** Where a case stands in the bookings queue (A-40). */
export type BookingStage = 'READY_TO_PREPARE' | 'AWAITING_CHECK' | 'EXCEPTION';

/** A case loan operations act on (work-queues "Bookings queue"). Money in integer centavos. */
export interface BookingQueueItem {
  id: string;
  reference: string;
  status: CaseStatus;
  stage: BookingStage;
  applicantName: string;
  amountCentavos: number;
  tenorMonths: number;
  /** The maker, for a case awaiting its check. */
  preparedBy: { id: string; displayName: string } | null;
  updatedAt: string;
}

/**
 * A case awaiting approval (work-queues "Approvals queue", A-48). Money in
 * integer centavos. `approvable` and `notApprovableReason` are for the
 * signed-in approver, from the same rule the API enforces (design D4, D9).
 */
export interface ApprovalQueueItem {
  id: string;
  reference: string;
  applicantName: string;
  requested: { amountCentavos: number; tenorMonths: number };
  recommendation: {
    kind: RecommendationKind;
    amountCentavos: number | null;
    tenorMonths: number | null;
    overrideReason: { code: OverrideReasonCode; label: string } | null;
    recommendedBy: { id: string; displayName: string };
    recommendedAt: string;
  };
  score: number | null;
  grade: Grade | null;
  approvable: boolean;
  notApprovableReason: ApprovalBlock | null;
}

/** A work queue page. */
export interface QueueResponse<T = never> {
  items: T[];
  count: number;
}
