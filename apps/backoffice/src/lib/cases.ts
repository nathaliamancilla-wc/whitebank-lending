import type { StaffRole } from './session';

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
  rulesetVersion: string;
  scorecardVersion: string;
  decidedAt: string;
  simulated: true;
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
