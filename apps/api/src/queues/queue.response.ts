import type { CaseStatus } from '../cases/case-status';
import type { ReasonCode } from '../decision/reason-codes';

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

/** A work queue page. The approvals queue stays empty until the referral-approval change. */
export interface QueueResponse<T = never> {
  items: T[];
  count: number;
}
