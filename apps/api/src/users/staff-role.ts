/**
 * The roles (docs/domain.md §2). Every role check compares against these.
 * Three are bank staff; `TEST_ADMIN` is the seeded testing account, not
 * staff: it alone switches simulator faults and it reads every case but acts
 * on none (A-65, A-66). The type keeps the name `StaffRole` to avoid a rename.
 */
export const STAFF_ROLES = ['LOAN_OFFICER', 'APPROVER', 'LOAN_OPERATIONS', 'TEST_ADMIN'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** The work queue each role lands on after sign-in; the testing account has none (A-68). */
export type LandingQueue = 'referrals' | 'approvals' | 'bookings';

export const LANDING_QUEUE: Record<StaffRole, LandingQueue | null> = {
  LOAN_OFFICER: 'referrals',
  APPROVER: 'approvals',
  LOAN_OPERATIONS: 'bookings',
  TEST_ADMIN: null,
};
