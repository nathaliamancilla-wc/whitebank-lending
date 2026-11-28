import type { BookedLoan, BookLoanRequest } from './booking';

/**
 * Ports for the providers the credit decision needs (ADR-005 R1). Workflow and
 * decision code depend only on these interfaces and tokens; simulators (and,
 * one day, real providers) implement them. Every method takes the applicant ID
 * and an AbortSignal, so a caller can bound how long it waits (ADR-005 R6).
 */

/** Injection tokens. Plain strings, so no framework type leaks into this package. */
export const CREDIT_BUREAU_PORT = 'CREDIT_BUREAU_PORT';
export const KYC_AML_PORT = 'KYC_AML_PORT';
export const CORE_BANKING_PORT = 'CORE_BANKING_PORT';

/** Depth of the applicant's credit file at the bureau. NONE means the bureau has no file. */
export type BureauFileDepth = 'FULL' | 'THIN' | 'NONE';

export interface CreditBureauReport {
  simulated: true;
  fileDepth: BureauFileDepth;
  /** Integer centavos (ADR-001 R1). 0 when there is no file. */
  monthlyObligationsCentavos: number;
  existingDefault: boolean;
  recentMissedPayment: boolean;
}

export interface KycAmlScreening {
  simulated: true;
  sanctionsMatch: boolean;
}

export interface CoreRelationship {
  simulated: true;
  /** Whole years; 0 when the applicant is not a customer. */
  yearsAsCustomer: number;
  stableSalaryInflow: boolean;
}

export interface CreditBureauPort {
  getReport(applicantId: string, signal: AbortSignal): Promise<CreditBureauReport>;
}

export interface KycAmlPort {
  screen(applicantId: string, signal: AbortSignal): Promise<KycAmlScreening>;
}

/** Relationship data for the decision, and booking (add-booking design D7; ADR-001 R6: the core calculates the schedule). */
export interface CoreBankingPort {
  getRelationship(applicantId: string, signal: AbortSignal): Promise<CoreRelationship>;
  bookLoan(req: BookLoanRequest, signal: AbortSignal): Promise<BookedLoan>;
}

export type ProviderName = 'bureau' | 'kyc-aml' | 'core' | 'e-signature' | 'disbursement';
export type ProviderFailure = 'outage' | 'timeout' | 'malformed';

/** A provider call's result: its answer, or why there is none (a failure is never an answer, domain §10). */
export type ProviderResult<T> = { status: 'answered'; response: T } | { status: 'unavailable'; reason: ProviderFailure };

/** A provider could not give a usable answer. Handled as "unavailable", never as a decline (domain §10). */
export class ProviderUnavailableError extends Error {
  constructor(
    readonly provider: ProviderName,
    readonly reason: ProviderFailure,
  ) {
    super(`${provider} unavailable (${reason})`);
    this.name = 'ProviderUnavailableError';
  }
}
