/**
 * Ports for the providers booking needs (add-booking design D7, ADR-003,
 * ADR-005). Every write carries an idempotency key the API derives from the
 * case, so a retry from any user or device can never create a second record.
 * No applicant data is sent: the case ID is enough (non-negotiable 13).
 * Money in integer centavos, rates in basis points per month (ADR-001).
 */

export const E_SIGNATURE_PORT = 'E_SIGNATURE_PORT';
export const DISBURSEMENT_PORT = 'DISBURSEMENT_PORT';

/** Book a loan in the core (`book-<caseId>`). The core calculates interest and schedule (ADR-001 R6). */
export interface BookLoanRequest {
  idempotencyKey: string;
  caseId: string;
  coreProductCode: string;
  principalCentavos: number;
  tenorMonths: number;
  monthlyRateBp: number;
}

export interface ScheduleRow {
  installmentNumber: number;
  /** `YYYY-MM-DD`. */
  dueDate: string;
  principalCentavos: number;
  interestCentavos: number;
  totalCentavos: number;
}

export interface BookedLoan {
  simulated: true;
  accountNumber: string;
  /** `YYYY-MM-DD`, Philippine time. */
  bookingDate: string;
  principalCentavos: number;
  interestCentavos: number;
  totalCentavos: number;
  monthlyRateBp: number;
  tenorMonths: number;
  schedule: ScheduleRow[];
}

/** Disburse the principal to the loan account (`disburse-<caseId>`). */
export interface DisburseRequest {
  idempotencyKey: string;
  caseId: string;
  accountNumber: string;
  amountCentavos: number;
}

export interface Disbursed {
  simulated: true;
  reference: string;
  amountCentavos: number;
  /** ISO 8601 instant. */
  disbursedAt: string;
}

export interface DisbursementPort {
  disburse(req: DisburseRequest, signal: AbortSignal): Promise<Disbursed>;
}

/** Record the simulated borrower's e-signature of the offer (`esign-<caseId>`). */
export interface SignOfferRequest {
  idempotencyKey: string;
  caseId: string;
  amountCentavos: number;
  tenorMonths: number;
  monthlyRateBp: number;
}

export interface OfferSigned {
  simulated: true;
  envelopeId: string;
  /** ISO 8601 instant. */
  signedAt: string;
}

export interface ESignaturePort {
  signOffer(req: SignOfferRequest, signal: AbortSignal): Promise<OfferSigned>;
}
