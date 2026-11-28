import type { StaffRole } from './session';

/** The six seeded demo users (docs/domain.md §2). Synthetic people; demo only. */
export const DEMO_ACCOUNTS: readonly { username: string; displayName: string; role: StaffRole; note?: string }[] = [
  { username: 'paolo.tan', displayName: 'Paolo Tan', role: 'LOAN_OFFICER' },
  { username: 'andrea.lim', displayName: 'Andrea Lim', role: 'LOAN_OFFICER' },
  { username: 'rina.aquino', displayName: 'Rina Aquino', role: 'APPROVER', note: 'up to ₱1,000,000' },
  { username: 'jose.santos', displayName: 'Jose Santos', role: 'APPROVER', note: 'up to ₱200,000' },
  { username: 'marco.bautista', displayName: 'Marco Bautista', role: 'LOAN_OPERATIONS' },
  { username: 'ella.reyes', displayName: 'Ella Reyes', role: 'LOAN_OPERATIONS' },
];
