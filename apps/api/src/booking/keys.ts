/** Server-derived idempotency keys (ADR-003 R1): one booking and one disbursement per case, from any user or device. */
export const bookKey = (caseId: string): string => `book-${caseId}`;
export const disburseKey = (caseId: string): string => `disburse-${caseId}`;
