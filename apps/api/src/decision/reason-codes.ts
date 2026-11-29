/**
 * Every reason code rule set v1 and scorecard v1 can produce, with the
 * plain-language label staff see (docs/domain.md §5, AC D7). Order here is
 * documentation only; the engine decides the order of codes on a decision.
 */
export const REASON_LABELS = {
  // Knockouts (domain §5.2)
  AGE_OUT_OF_RANGE: 'Age on the application date is outside 21 to 65',
  SANCTIONS_MATCH: 'KYC/AML screening found a sanctions or watchlist match',
  EXISTING_DEFAULT: 'The credit bureau reports a current default',
  DTI_ABOVE_CAP: 'Debt-to-income is above 60%',
  // Provider unavailable (domain §5.4, §10; A-25)
  BUREAU_UNAVAILABLE: 'Credit bureau unavailable: the case needs manual review',
  AML_UNAVAILABLE: 'KYC/AML screening unavailable: the case needs manual review',
  CORE_UNAVAILABLE: 'Core banking unavailable: relationship data could not be checked',
  // Score decline and its negative factors (domain §5.5; A-32)
  SCORE_BELOW_THRESHOLD: 'Credit score is below 600',
  HIGH_DTI: 'Debt-to-income is 45% or more',
  RECENT_MISSED_PAYMENT: 'The credit bureau reports a recent missed payment',
  // Referral triggers (domain §5.4)
  SCORE_GREY_ZONE: 'Credit score is in the 600 to 699 review band',
  THIN_FILE: 'Thin bureau file: too little credit history to score confidently',
  NO_BUREAU_FILE: 'No credit bureau file for the applicant',
  DTI_ABOVE_40: 'Debt-to-income is above 40%',
  AMOUNT_ABOVE_AUTO_LIMIT: 'Amount is above the ₱300,000 auto-approval limit',
} as const;

export type ReasonCode = keyof typeof REASON_LABELS;

export const REASON_CODES = Object.keys(REASON_LABELS) as ReasonCode[];

/** The codes a provider failure adds (docs/domain.md §5.4). A referral carrying one can be decided again (X3, A-79). */
export const PROVIDER_UNAVAILABLE_CODES: readonly ReasonCode[] = ['BUREAU_UNAVAILABLE', 'AML_UNAVAILABLE', 'CORE_UNAVAILABLE'];

export function reasonLabel(code: ReasonCode): string {
  return REASON_LABELS[code];
}

/** What each knockout rule checks, for the case view (rule results). */
export const RULE_LABELS = {
  AGE: 'Age on the application date is 21 to 65',
  SANCTIONS: 'No sanctions or watchlist match',
  EXISTING_DEFAULT: 'No current default at the bureau',
  DTI_CAP: 'Debt-to-income is at most 60%',
} as const;
