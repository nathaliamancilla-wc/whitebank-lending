/** Name of the API's HttpOnly session cookie. The console never reads its contents. */
export const SESSION_COOKIE = 'wb_session';

/** The three staff roles and the seeded testing account, which is not staff (A-65). */
export type StaffRole = 'LOAN_OFFICER' | 'APPROVER' | 'LOAN_OPERATIONS' | 'TEST_ADMIN';
export type LandingQueue = 'referrals' | 'approvals' | 'bookings';

/** The API's public user view (GET /auth/me, POST /auth/sign-in). */
export interface StaffUser {
  id: string;
  username: string;
  displayName: string;
  role: StaffRole;
  authorityCentavos: number | null;
  allowedGrades: string[] | null;
  /** The role's work queue; null for the testing account, which has none (A-68). */
  landingQueue: LandingQueue | null;
}

export const ROLE_LABEL: Record<StaffRole, string> = {
  LOAN_OFFICER: 'Loan officer',
  APPROVER: 'Approver',
  LOAN_OPERATIONS: 'Loan operations',
  TEST_ADMIN: 'Test admin',
};

const LANDING_PATH: Record<StaffRole, string> = {
  LOAN_OFFICER: '/queues/referrals',
  APPROVER: '/queues/approvals',
  LOAN_OPERATIONS: '/queues/bookings',
  // The testing account has no queue: it lands on Simulator controls (A-68).
  TEST_ADMIN: '/simulators',
};

/** Where each role lands after sign-in. Convenience only: the API enforces access. */
export function landingPathFor(role: StaffRole): string {
  return LANDING_PATH[role];
}
