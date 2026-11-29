import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import type { CaseStatus } from './case-status';

/** Approved and every status reachable from it (docs/domain.md §9): what loan operations may see (A-28). */
export const OPERATIONS_VISIBLE: ReadonlySet<CaseStatus> = new Set<CaseStatus>([
  'APPROVED',
  'SIGNED',
  'OFFER_DECLINED',
  'PENDING_BOOKING_CHECK',
  'BOOKED',
  'BOOKING_FAILED',
  'DISBURSED',
  'DISBURSEMENT_FAILED',
]);

/** What visibility needs beyond the case row: who decided its referral, if anyone. */
export interface VisibilityFacts {
  decidedBy: string | null;
}

/**
 * Who may read a case (access-control "Users see only the cases their role
 * allows", ADR-002 R5). A loan officer sees the cases they created (A-53);
 * loan operations see cases from Approved onward (A-28); an approver sees every
 * case awaiting approval and the cases they decided (A-48, A-49); the testing
 * account sees every case and acts on none, since no action route admits it (A-66).
 */
export function canViewCase(
  user: Pick<AuthenticatedUser, 'id' | 'role'>,
  loanCase: { createdBy: string; status: CaseStatus },
  facts: VisibilityFacts = { decidedBy: null },
): boolean {
  switch (user.role) {
    case 'LOAN_OFFICER':
      return loanCase.createdBy === user.id;
    case 'LOAN_OPERATIONS':
      return OPERATIONS_VISIBLE.has(loanCase.status);
    case 'APPROVER':
      return loanCase.status === 'PENDING_APPROVAL' || facts.decidedBy === user.id;
    case 'TEST_ADMIN':
      return true;
  }
}
