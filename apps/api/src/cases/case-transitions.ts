import type { CaseStatus } from './case-status';

/**
 * The only status changes a case may make (docs/domain.md §9, design D4).
 * Anything not listed is refused with 409 by CaseTransitionService. End
 * statuses have no outgoing transitions.
 */
export const CASE_TRANSITIONS: Readonly<Record<CaseStatus, readonly CaseStatus[]>> = {
  SUBMITTED: ['AUTO_DECLINED', 'REFERRED', 'APPROVED'],
  REFERRED: ['PENDING_APPROVAL'],
  PENDING_APPROVAL: ['APPROVED', 'DECLINED'],
  APPROVED: ['SIGNED', 'OFFER_DECLINED'],
  SIGNED: ['PENDING_BOOKING_CHECK'],
  PENDING_BOOKING_CHECK: ['SIGNED', 'BOOKED', 'BOOKING_FAILED'],
  BOOKING_FAILED: ['BOOKED'],
  BOOKED: ['DISBURSED', 'DISBURSEMENT_FAILED'],
  DISBURSEMENT_FAILED: ['DISBURSED'],
  AUTO_DECLINED: [],
  DECLINED: [],
  OFFER_DECLINED: [],
  DISBURSED: [],
};

export function isAllowedTransition(from: CaseStatus, to: CaseStatus): boolean {
  return CASE_TRANSITIONS[from].includes(to);
}
