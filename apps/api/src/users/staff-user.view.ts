import type { LandingQueue, StaffRole } from './staff-role';

/**
 * What the API returns about a staff user. Never includes the password hash.
 * `authorityCentavos` is an integer number of centavos (ADR-001 R1), null for non-approvers.
 */
export interface StaffUserView {
  id: string;
  username: string;
  displayName: string;
  role: StaffRole;
  authorityCentavos: number | null;
  allowedGrades: string[] | null;
  landingQueue: LandingQueue;
}
