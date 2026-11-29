import type { StaffRole } from './session';

/**
 * The seeded demo users (docs/domain.md §2): six staff and the testing account,
 * listed apart (A-67). Synthetic people; demo only.
 */
export const DEMO_ACCOUNTS: readonly { username: string; displayName: string; role: StaffRole; note?: string; testing?: true }[] = [
  { username: 'paolo.tan', displayName: 'Paolo Tan', role: 'LOAN_OFFICER' },
  { username: 'andrea.lim', displayName: 'Andrea Lim', role: 'LOAN_OFFICER' },
  { username: 'rina.aquino', displayName: 'Rina Aquino', role: 'APPROVER', note: 'up to ₱1,000,000' },
  { username: 'jose.santos', displayName: 'Jose Santos', role: 'APPROVER', note: 'up to ₱200,000' },
  { username: 'marco.bautista', displayName: 'Marco Bautista', role: 'LOAN_OPERATIONS' },
  { username: 'ella.reyes', displayName: 'Ella Reyes', role: 'LOAN_OPERATIONS' },
  { username: 'test.admin', displayName: 'Test Admin', role: 'TEST_ADMIN', note: 'switches simulated services; reads every case', testing: true },
];
