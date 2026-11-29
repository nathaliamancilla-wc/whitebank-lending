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

/**
 * Moves allowed only with their own action: deciding an outage referral again
 * (X3, close-audit-gaps design D4). Kept out of CASE_TRANSITIONS so a stale
 * caller that meant another move can never use them.
 */
export const RERUN_TRANSITIONS: Readonly<Partial<Record<CaseStatus, Readonly<Record<string, CaseStatus>>>>> = {
  REFERRED: {
    DECISION_RERUN_AUTO_APPROVED: 'APPROVED',
    DECISION_RERUN_AUTO_DECLINED: 'AUTO_DECLINED',
    DECISION_RERUN_REFERRED: 'REFERRED',
  },
};

/** True when `from → to` is in docs/domain.md §9, or is a decide-again move made with its own action. */
export function isAllowedTransition(from: CaseStatus, to: CaseStatus, action?: string): boolean {
  if (CASE_TRANSITIONS[from].includes(to)) return true;
  const gated = RERUN_TRANSITIONS[from];
  return action !== undefined && gated !== undefined && Object.hasOwn(gated, action) && gated[action] === to;
}
