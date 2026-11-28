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

/** A work queue page. Approvals and bookings stay empty until their slices. */
export interface QueueResponse<T = never> {
  items: T[];
  count: number;
}
