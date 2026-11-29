import type { StaffRole } from '../../users/staff-role';

export interface SeedStaffUser {
  username: string;
  displayName: string;
  role: StaffRole;
  authorityCentavos: number | null;
  allowedGrades: string[] | null;
}

/** The six seeded staff users and the testing account, exactly as in docs/domain.md §2. Synthetic people. */
export const SEED_STAFF_USERS: readonly SeedStaffUser[] = [
  { username: 'paolo.tan', displayName: 'Paolo Tan', role: 'LOAN_OFFICER', authorityCentavos: null, allowedGrades: null },
  { username: 'andrea.lim', displayName: 'Andrea Lim', role: 'LOAN_OFFICER', authorityCentavos: null, allowedGrades: null },
  // ₱1,000,000 = 100,000,000 centavos
  { username: 'rina.aquino', displayName: 'Rina Aquino', role: 'APPROVER', authorityCentavos: 100_000_000, allowedGrades: ['A', 'B', 'C'] },
  // ₱200,000 = 20,000,000 centavos
  { username: 'jose.santos', displayName: 'Jose Santos', role: 'APPROVER', authorityCentavos: 20_000_000, allowedGrades: ['A', 'B', 'C'] },
  { username: 'marco.bautista', displayName: 'Marco Bautista', role: 'LOAN_OPERATIONS', authorityCentavos: null, allowedGrades: null },
  { username: 'ella.reyes', displayName: 'Ella Reyes', role: 'LOAN_OPERATIONS', authorityCentavos: null, allowedGrades: null },
  // Not staff: switches simulator faults and reads every case, acts on none (A-65, A-66).
  { username: 'test.admin', displayName: 'Test Admin', role: 'TEST_ADMIN', authorityCentavos: null, allowedGrades: null },
];
