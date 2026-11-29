/**
 * Plain-language labels for the activity-history action codes the API records
 * (staff-console spec, B6). The code itself is still shown next to the label.
 * Booking and disbursement entries name the simulated services (U3, align-with-brief D3).
 */
export const HISTORY_ACTION_LABEL: Record<string, string> = {
  APPLICATION_SUBMITTED: 'Application submitted',
  DECISION_AUTO_APPROVED: 'Automated decision: auto-approved',
  DECISION_REFERRED: 'Automated decision: referred for review',
  DECISION_AUTO_DECLINED: 'Automated decision: auto-declined',
  DECISION_RERUN_AUTO_APPROVED: 'Decided again after a provider outage: auto-approved',
  DECISION_RERUN_REFERRED: 'Decided again after a provider outage: referred for review',
  DECISION_RERUN_AUTO_DECLINED: 'Decided again after a provider outage: auto-declined',
  RECOMMENDED_APPROVE_AS_REQUESTED: 'Recommended: approve as requested',
  RECOMMENDED_COUNTER_OFFER: 'Recommended: counter-offer',
  RECOMMENDED_DECLINE: 'Recommended: decline',
  REFERRAL_APPROVED: 'Approved by an approver',
  REFERRAL_DECLINED: 'Declined by an approver',
  OFFER_ACCEPTED_AND_SIGNED: 'Offer accepted and e-signed (simulated borrower)',
  OFFER_DECLINED: 'Offer declined (simulated borrower)',
  BOOKING_PREPARED: 'Booking prepared',
  BOOKING_REJECTED: 'Booking rejected by the checker',
  LOAN_BOOKED: 'Loan booked in the simulated core',
  BOOKING_FAILED: 'Booking failed at the simulated core',
  LOAN_DISBURSED: 'Loan disbursed (simulated)',
  DISBURSEMENT_FAILED: 'Disbursement failed (simulated)',
};

/** The label for an action code; an unknown code is shown as itself rather than hidden. */
export function historyActionLabel(action: string): string {
  return Object.hasOwn(HISTORY_ACTION_LABEL, action) ? HISTORY_ACTION_LABEL[action] : action;
}
