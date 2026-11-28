import type { AuthenticatedUser } from '../common/auth/authenticated-user';

/**
 * Who may read a case (access-control "Users see only the cases their role
 * allows", ADR-002 R5, design D6). In this slice every case is SUBMITTED: a
 * loan officer sees the cases they created, and approvers and loan operations
 * see none. Slices 4 and 5 widen this with their own scenarios (approvers:
 * awaiting approval; officers: cases they recommended; operations: Approved
 * onward, docs/domain.md §2).
 */
export function canViewCase(user: Pick<AuthenticatedUser, 'id' | 'role'>, loanCase: { createdBy: string }): boolean {
  switch (user.role) {
    case 'LOAN_OFFICER':
      return loanCase.createdBy === user.id;
    case 'APPROVER':
    case 'LOAN_OPERATIONS':
      return false;
  }
}
