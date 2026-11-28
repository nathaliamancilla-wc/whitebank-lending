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

/**
 * Who may read a case (access-control "Users see only the cases their role
 * allows", ADR-002 R5). A loan officer sees the cases they created; loan
 * operations see cases from Approved onward (A-28); approvers see none until
 * the referral-approval slice adds cases awaiting approval (and officers'
 * recommended cases), each with its own scenarios.
 */
export function canViewCase(user: Pick<AuthenticatedUser, 'id' | 'role'>, loanCase: { createdBy: string; status: CaseStatus }): boolean {
  switch (user.role) {
    case 'LOAN_OFFICER':
      return loanCase.createdBy === user.id;
    case 'LOAN_OPERATIONS':
      return OPERATIONS_VISIBLE.has(loanCase.status);
    case 'APPROVER':
      return false;
  }
}
