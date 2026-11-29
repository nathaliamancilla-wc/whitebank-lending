/**
 * The approver's decline reason codes (docs/domain.md §6, A-72), with the
 * labels staff see. Required on every approver decline, beside the free-text
 * reason (A-52). Stored on `referral_decision.reason_code`; the database enum
 * `decline_reason` holds the same values (align-with-brief design D2).
 */
export const DECLINE_REASON_LABELS = {
  CAPACITY_TO_REPAY: 'Income does not support the repayments',
  CREDIT_HISTORY: 'Credit history does not meet policy',
  INSUFFICIENT_INFORMATION: 'Not enough verified information to approve',
  OUTSIDE_POLICY: 'Outside lending policy',
  OTHER: 'Other (see reason)',
} as const;
export type DeclineReasonCode = keyof typeof DECLINE_REASON_LABELS;
export const DECLINE_REASON_CODES = Object.keys(DECLINE_REASON_LABELS) as DeclineReasonCode[];

export const DECLINE_REASON_CODE_MESSAGE = 'Choose a reason code for this decline.';
