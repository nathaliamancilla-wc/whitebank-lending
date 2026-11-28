/**
 * Recommendation kinds and override reason codes for referral review
 * (docs/domain.md §6, A-47, A-50), with the plain-language labels staff see and
 * the fixed messages of add-referral-approval design D3, D4 and D6. Messages
 * are fixed text, never computed from centavos (ADR-001 R7).
 */
export const RECOMMENDATION_KINDS = ['APPROVE_AS_REQUESTED', 'COUNTER_OFFER', 'DECLINE'] as const;
export type RecommendationKind = (typeof RECOMMENDATION_KINDS)[number];

export const OVERRIDE_REASON_LABELS = {
  INCOME_NOT_SUFFICIENT: 'Income is not sufficient for the requested loan',
  THIN_FILE_REDUCE_EXPOSURE: 'Thin file: reduce exposure',
  POLICY_EXCEPTION: 'Policy exception',
  OTHER: 'Other (see rationale)',
} as const;
export type OverrideReasonCode = keyof typeof OVERRIDE_REASON_LABELS;
export const OVERRIDE_REASON_CODES = Object.keys(OVERRIDE_REASON_LABELS) as OverrideReasonCode[];

/** History actions of the review (design D4). */
export const RECOMMENDATION_ACTION: Record<RecommendationKind, string> = {
  APPROVE_AS_REQUESTED: 'RECOMMENDED_APPROVE_AS_REQUESTED',
  COUNTER_OFFER: 'RECOMMENDED_COUNTER_OFFER',
  DECLINE: 'RECOMMENDED_DECLINE',
};
export const REFERRAL_APPROVED = 'REFERRAL_APPROVED';
export const REFERRAL_DECLINED = 'REFERRAL_DECLINED';

// Field messages (400).
export const KIND_MESSAGE = 'Choose approve as requested, counter-offer or decline.';
export const REASON_CODE_MESSAGE = 'Choose a reason for this override.';
export const RATIONALE_MESSAGE = 'Explain this override.';
export const RATIONALE_LENGTH_MESSAGE = 'The rationale must be 500 characters or fewer.';
export const NOT_FOR_APPROVE_AS_REQUESTED_MESSAGE = 'Approve as requested takes no terms, reason or rationale.';
export const NOT_FOR_DECLINE_MESSAGE = 'A decline recommendation has no amount or tenor.';
export const COUNTER_AMOUNT_MESSAGE = 'Counter-offer amount must be between ₱20,000 and the requested amount, in whole pesos.';
export const COUNTER_TENOR_MESSAGE = 'Counter-offer tenor must be between 6 and 36 months, in whole months.';
export const COUNTER_UNCHANGED_MESSAGE = 'A counter-offer must change the amount, the tenor, or both.';
export const DECLINE_REASON_MESSAGE = 'Give a reason for declining this case.';
export const DECLINE_REASON_LENGTH_MESSAGE = 'The reason must be 500 characters or fewer.';

// Conflicts (409) and refusals (403).
export const NOT_REFERRED_DETAIL = 'This case is not waiting for a recommendation.';
export const DECLINE_ONLY_DETAIL = 'This case has no approvable grade (A–C), so it can only be recommended for decline.';
export const NOT_AWAITING_APPROVAL_DETAIL = 'This case is no longer awaiting approval.';
export const DECLINE_RECOMMENDED_DETAIL = 'The officer recommended decline, so this case can only be declined.';
export const NO_APPROVABLE_GRADE_DETAIL = 'This case has no approvable grade (A–C), so it can only be declined.';
export const ABOVE_AUTHORITY_DETAIL = 'This amount is above your approval authority. An approver with enough authority must approve it.';
export const GRADE_NOT_ALLOWED_DETAIL = 'This grade is outside the grades you may approve.';
export const RECOMMENDER_DETAIL = 'You recommended this case, so another user must approve or decline it.';
