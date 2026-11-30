import { formatPesos } from './money';
import type { StaffRole, StaffUser } from './session';

/** Mirrors the API's case statuses (docs/domain.md §9). */
export type CaseStatus =
  | 'SUBMITTED'
  | 'AUTO_DECLINED'
  | 'REFERRED'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'DECLINED'
  | 'SIGNED'
  | 'OFFER_DECLINED'
  | 'PENDING_BOOKING_CHECK'
  | 'BOOKED'
  | 'BOOKING_FAILED'
  | 'DISBURSED'
  | 'DISBURSEMENT_FAILED';

export const STATUS_LABEL: Record<CaseStatus, string> = {
  SUBMITTED: 'Submitted',
  AUTO_DECLINED: 'Auto-declined',
  REFERRED: 'Referred',
  PENDING_APPROVAL: 'Pending approval',
  APPROVED: 'Approved',
  DECLINED: 'Declined',
  SIGNED: 'Signed',
  OFFER_DECLINED: 'Offer declined',
  PENDING_BOOKING_CHECK: 'Pending booking check',
  BOOKED: 'Booked',
  BOOKING_FAILED: 'Booking failed',
  DISBURSED: 'Disbursed',
  DISBURSEMENT_FAILED: 'Disbursement failed',
};

/** `GET /applicants` item. */
export interface Applicant {
  id: string;
  fullName: string;
  birthDate: string;
}

/** `GET /cases` item. Money in integer centavos. */
export interface CaseListItem {
  id: string;
  reference: string;
  status: CaseStatus;
  applicantName: string;
  amountCentavos: number;
  tenorMonths: number;
  createdAt: string;
}

/** `GET /cases/:id` and `POST /cases` body. Money in integer centavos. */
export interface CaseView {
  id: string;
  reference: string;
  status: CaseStatus;
  productCode: string;
  productConfigVersion: string;
  applicant: Applicant;
  amountCentavos: number;
  tenorMonths: number;
  declaredMonthlyIncomeCentavos: number;
  createdBy: { id: string; displayName: string };
  createdAt: string;
  updatedAt: string;
  history: {
    action: string;
    fromStatus: CaseStatus | null;
    toStatus: CaseStatus;
    actor: { id: string; displayName: string; role: StaffRole };
    occurredAt: string;
    requestId: string;
  }[];
  decision: DecisionView | null;
  /** Decisions superseded by deciding the case again (X3), oldest first. Optional for an older API (A-80). */
  earlierDecisions?: EarlierDecisionView[];
  referral: ReferralView | null;
  offer: OfferView | null;
  bookingChecklist: ChecklistItem[] | null;
  booking: BookingView | null;
  loanAccount: LoanAccountView | null;
  disbursement: DisbursementView | null;
  bookingAttempts: BookingAttemptView[];
}

type Person = { id: string; displayName: string };

/** The offer of an approved case (loan-offers spec). Money in centavos, rate in basis points per month. */
export interface OfferView {
  amountCentavos: number;
  tenorMonths: number;
  grade: string;
  monthlyRateBp: number;
  interestCentavos: number;
  totalRepayableCentavos: number;
  /** Estimated installments (ADR-001 R8, A-86); optional so an older API still shows the offer (A-80). */
  monthlyInstallmentCentavos?: number;
  lastInstallmentCentavos?: number;
  acceptance: { envelopeId: string; signedAt: string; recordedBy: Person; simulated: true } | null;
}

export type ChecklistKey = 'decisionComplete' | 'offerAccepted' | 'documentsSigned';
export interface ChecklistItem {
  key: ChecklistKey;
  label: string;
  passed: boolean;
}

export interface BookingView {
  preparedBy: Person;
  preparedAt: string;
  checklist: ChecklistItem[];
  check: { checkedBy: Person; outcome: 'APPROVED' | 'REJECTED'; reason: string | null; checkedAt: string } | null;
}

export interface LoanAccountView {
  accountNumber: string;
  principalCentavos: number;
  interestCentavos: number;
  totalCentavos: number;
  monthlyRateBp: number;
  tenorMonths: number;
  bookingDate: string;
  schedule: { installmentNumber: number; dueDate: string; principalCentavos: number; interestCentavos: number; totalCentavos: number }[];
  simulated: true;
}

export interface DisbursementView {
  reference: string;
  amountCentavos: number;
  disbursedAt: string;
  simulated: true;
}

export interface BookingAttemptView {
  kind: 'BOOKING' | 'DISBURSEMENT';
  outcome: 'SUCCEEDED' | 'FAILED';
  failureReason: 'outage' | 'timeout' | 'malformed' | null;
  idempotencyKey: string;
  actor: Person & { role: StaffRole };
  requestId: string;
  attemptedAt: string;
}

/** A case in the bookings queue (A-40). */
export interface BookingQueueItem {
  id: string;
  reference: string;
  status: CaseStatus;
  stage: 'READY_TO_PREPARE' | 'AWAITING_CHECK' | 'EXCEPTION';
  applicantName: string;
  amountCentavos: number;
  tenorMonths: number;
  preparedBy: Person | null;
  updatedAt: string;
}

/** "1.2%" from 120 basis points per month, without floats. */
export function formatMonthlyRate(bp: number): string {
  const whole = Math.trunc(bp / 100);
  const rest = String(bp % 100).padStart(2, '0').replace(/0+$/, '');
  return `${whole}${rest ? `.${rest}` : ''}% per month`;
}

export const SIMULATED_BORROWER_LABEL = 'Simulated borrower action';
export const SIMULATED_CORE_LABEL = 'From the simulated core and disbursement services';

export type DecisionOutcome = 'AUTO_APPROVED' | 'REFERRED' | 'AUTO_DECLINED';

export const OUTCOME_LABEL: Record<DecisionOutcome, string> = {
  AUTO_APPROVED: 'Auto-approved',
  REFERRED: 'Referred for review',
  AUTO_DECLINED: 'Auto-declined',
};

/** The latest automated decision on a case. DTI is a string such as "16.1", never a float. */
export interface DecisionView {
  outcome: DecisionOutcome;
  score: number | null;
  grade: string | null;
  dtiPercent: string | null;
  reasons: { code: string; label: string }[];
  ruleResults: { rule: string; label: string; result: 'pass' | 'fail' | 'not_evaluated' }[];
  providers: { bureau: 'answered' | 'unavailable'; kycAml: 'answered' | 'unavailable'; core: 'answered' | 'unavailable' };
  /** What each simulated provider returned, from the stored inputs; null when it was unavailable (align-with-brief D1). */
  providerData: ProviderData;
  rulesetVersion: string;
  scorecardVersion: string;
  decidedAt: string;
  /**
   * Whether re-running the stored inputs through the stored versions gives the
   * identical result (D8). Optional: an API older than the console omits it (A-80).
   */
  replay?: { identical: boolean };
  simulated: true;
}

/** A decision superseded by deciding the case again after an outage (X3). */
export interface EarlierDecisionView {
  outcome: DecisionOutcome;
  reasons: { code: string; label: string }[];
  rulesetVersion: string;
  scorecardVersion: string;
  decidedAt: string;
}

export interface ProviderData {
  bureau: { fileDepth: 'FULL' | 'THIN' | 'NONE'; monthlyObligationsCentavos: number; existingDefault: boolean; recentMissedPayment: boolean } | null;
  kycAml: { sanctionsMatch: boolean } | null;
  core: { yearsAsCustomer: number; stableSalaryInflow: boolean } | null;
}

const FILE_DEPTH_LABEL = { FULL: 'Full file', THIN: 'Thin file', NONE: 'No bureau file' } as const;

/** The facts shown under each provider on the decision card (D1); empty when the provider was unavailable. */
export function providerFacts(p: ProviderData): Record<keyof ProviderData, string[]> {
  const years = (n: number) => `${n} ${n === 1 ? 'year' : 'years'} as a customer`;
  return {
    bureau: p.bureau
      ? [
          FILE_DEPTH_LABEL[p.bureau.fileDepth],
          `${formatPesos(p.bureau.monthlyObligationsCentavos)} a month in obligations`,
          p.bureau.existingDefault ? 'existing default' : 'no default',
          p.bureau.recentMissedPayment ? 'recent missed payment' : 'no recent missed payment',
        ]
      : [],
    kycAml: p.kycAml ? [p.kycAml.sanctionsMatch ? 'Sanctions or watchlist match' : 'No sanctions match'] : [],
    core: p.core ? [p.core.yearsAsCustomer === 0 ? 'Not a customer' : years(p.core.yearsAsCustomer), p.core.stableSalaryInflow ? 'stable salary inflow' : 'no stable salary inflow'] : [],
  };
}

/** A referred case in the referrals queue. */
export interface ReferralQueueItem {
  id: string;
  reference: string;
  applicantName: string;
  amountCentavos: number;
  tenorMonths: number;
  reasons: { code: string; label: string }[];
  decidedAt: string;
}

export interface SimulatorView {
  name: string;
  label: string;
  fault: 'none' | 'outage' | 'timeout' | 'malformed';
  simulated: true;
}

export const SIMULATED_PROVIDER_LABEL = 'Simulated provider data';
export const SIMULATED_SERVICES_LABEL = 'Simulated services: demo only';

/** The form's own field names. */
export type ApplicationField = 'applicant' | 'amount' | 'tenor' | 'income';

const API_FIELD_TO_FORM: Record<string, ApplicationField> = {
  applicantId: 'applicant',
  amountCentavos: 'amount',
  tenorMonths: 'tenor',
  declaredMonthlyIncomeCentavos: 'income',
};

/** The form field an API `errors[].field` belongs to, or null if it has none (e.g. `Idempotency-Key`). */
export function fieldForApiError(apiField: string): ApplicationField | null {
  return Object.hasOwn(API_FIELD_TO_FORM, apiField) ? API_FIELD_TO_FORM[apiField] : null;
}

/**
 * Product PL v1 limits, mirrored for quick feedback only; the API is the
 * control and its messages are shown when it rejects a field. Same wording as
 * the API's.
 */
export const LIMITS = {
  amount: { min: 2_000_000, max: 50_000_000, message: 'Amount must be between ₱20,000 and ₱500,000, in whole pesos.' },
  tenor: { min: 6, max: 36, message: 'Tenor must be between 6 and 36 months, in whole months.' },
  income: { min: 100, max: 1_000_000_000, message: 'Declared monthly income must be between ₱1 and ₱10,000,000, in whole pesos.' },
  applicant: { message: 'Choose an applicant from the list.' },
} as const;

export const SYNTHETIC_LABEL = 'Synthetic data: demo applicants only';
export const ROLE_NOT_ALLOWED = 'Your role does not allow this action.';

export type RecommendationKind = 'APPROVE_AS_REQUESTED' | 'COUNTER_OFFER' | 'DECLINE';

export const RECOMMENDATION_KIND_LABEL: Record<RecommendationKind, string> = {
  APPROVE_AS_REQUESTED: 'Approve as requested',
  COUNTER_OFFER: 'Counter-offer',
  DECLINE: 'Decline',
};

/** The override reasons the form offers (docs/domain.md §6). The API returns the stored label with each recommendation. */
export const OVERRIDE_REASON_OPTIONS = [
  { code: 'INCOME_NOT_SUFFICIENT', label: 'Income is not sufficient for the requested loan' },
  { code: 'THIN_FILE_REDUCE_EXPOSURE', label: 'Thin file: reduce exposure' },
  { code: 'POLICY_EXCEPTION', label: 'Policy exception' },
  { code: 'OTHER', label: 'Other (see rationale)' },
] as const;

/** The approver's decline reason codes (docs/domain.md §6, A-72). The API returns the stored label with each decline. */
export const DECLINE_REASON_OPTIONS = [
  { code: 'CAPACITY_TO_REPAY', label: 'Income does not support the repayments' },
  { code: 'CREDIT_HISTORY', label: 'Credit history does not meet policy' },
  { code: 'INSUFFICIENT_INFORMATION', label: 'Not enough verified information to approve' },
  { code: 'OUTSIDE_POLICY', label: 'Outside lending policy' },
  { code: 'OTHER', label: 'Other (see reason)' },
] as const;
export type DeclineReasonCode = (typeof DECLINE_REASON_OPTIONS)[number]['code'];

/** The referral part of a case (referral-approval spec). Money in integer centavos. */
export interface ReferralView {
  automatedRecommendation: { kind: 'APPROVE_AS_REQUESTED'; amountCentavos: number; tenorMonths: number };
  approvableGrade: boolean;
  /** An outage referral the creating officer can decide again (X3, A-79). The API checks it again. Optional for an older API (A-80). */
  canDecideAgain?: boolean;
  recommendation: {
    kind: RecommendationKind;
    amountCentavos: number | null;
    tenorMonths: number | null;
    overrideReason: { code: string; label: string } | null;
    rationale: string | null;
    recommendedBy: Person;
    recommendedAt: string;
  } | null;
  decision: {
    outcome: 'APPROVED' | 'DECLINED';
    amountCentavos: number | null;
    tenorMonths: number | null;
    grade: string | null;
    reason: string | null;
    /** A decline's reason code and label (A-72); null for approvals and older declines. */
    reasonCode: string | null;
    reasonLabel: string | null;
    decidedBy: Person;
    decidedAt: string;
  } | null;
}

export type ApprovalBlock = 'DECLINE_RECOMMENDED' | 'NO_APPROVABLE_GRADE' | 'ABOVE_AUTHORITY' | 'GRADE_NOT_ALLOWED';

/** A case in the approvals queue (A-48). `approvable` is for the signed-in approver, decided by the API. */
export interface ApprovalQueueItem {
  id: string;
  reference: string;
  applicantName: string;
  requested: { amountCentavos: number; tenorMonths: number };
  recommendation: {
    kind: RecommendationKind;
    amountCentavos: number | null;
    tenorMonths: number | null;
    overrideReason: { code: string; label: string } | null;
    recommendedBy: Person;
    recommendedAt: string;
  };
  score: number | null;
  grade: string | null;
  approvable: boolean;
  notApprovableReason: ApprovalBlock | null;
}

const APPROVABLE_GRADES = ['A', 'B', 'C'];

/**
 * The API's approval rule (add-referral-approval design D4), mirrored only to
 * hide the Approve button and explain why (ADR-002 R8). The API decides.
 */
export function approvalBlockFor(
  approver: Pick<StaffUser, 'authorityCentavos' | 'allowedGrades'>,
  recommendation: { kind: RecommendationKind; amountCentavos: number | null },
  grade: string | null,
): ApprovalBlock | null {
  if (recommendation.kind === 'DECLINE') return 'DECLINE_RECOMMENDED';
  if (grade === null || !APPROVABLE_GRADES.includes(grade)) return 'NO_APPROVABLE_GRADE';
  if (approver.authorityCentavos === null || recommendation.amountCentavos === null || recommendation.amountCentavos > approver.authorityCentavos) {
    return 'ABOVE_AUTHORITY';
  }
  if (!approver.allowedGrades || !approver.allowedGrades.includes(grade)) return 'GRADE_NOT_ALLOWED';
  return null;
}

/** Short flag for the approvals queue. */
export const APPROVAL_BLOCK_FLAG: Record<ApprovalBlock, string> = {
  DECLINE_RECOMMENDED: 'Decline only: the officer recommended decline',
  NO_APPROVABLE_GRADE: 'Decline only: no approvable grade',
  ABOVE_AUTHORITY: 'Above your approval authority',
  GRADE_NOT_ALLOWED: 'Grade outside your approval grades',
};

/** The note shown on the case page instead of the Approve button. */
export function approvalBlockNote(block: ApprovalBlock, authorityCentavos: number | null): string {
  switch (block) {
    case 'DECLINE_RECOMMENDED':
      return 'The officer recommended decline, so this case can only be declined.';
    case 'NO_APPROVABLE_GRADE':
      return 'This case has no approvable grade (A–C), so it can only be declined.';
    case 'ABOVE_AUTHORITY':
      return authorityCentavos === null
        ? 'This amount is above your approval authority.'
        : `This amount is above your approval authority of ${formatPesos(authorityCentavos)}. An approver with enough authority must approve it.`;
    case 'GRADE_NOT_ALLOWED':
      return 'This grade is outside the grades you may approve.';
  }
}

/** "₱120,000.00 for 36 months" for a recommendation, or "Decline". */
export function recommendationTerms(r: { kind: RecommendationKind; amountCentavos: number | null; tenorMonths: number | null }): string {
  if (r.kind === 'DECLINE' || r.amountCentavos === null || r.tenorMonths === null) return RECOMMENDATION_KIND_LABEL[r.kind];
  return `${RECOMMENDATION_KIND_LABEL[r.kind]}: ${formatPesos(r.amountCentavos)} for ${r.tenorMonths} months`;
}
