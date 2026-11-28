/** The three staff roles (docs/domain.md §2). Every role check compares against these. */
export const STAFF_ROLES = ['LOAN_OFFICER', 'APPROVER', 'LOAN_OPERATIONS'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** The work queue each role lands on after sign-in. */
export type LandingQueue = 'referrals' | 'approvals' | 'bookings';

export const LANDING_QUEUE: Record<StaffRole, LandingQueue> = {
  LOAN_OFFICER: 'referrals',
  APPROVER: 'approvals',
  LOAN_OPERATIONS: 'bookings',
};
