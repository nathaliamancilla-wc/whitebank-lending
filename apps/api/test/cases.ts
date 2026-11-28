import { randomUUID } from 'node:crypto';
import type { DataSource, EntityManager } from 'typeorm';
import type { CaseStatus } from '../src/cases/case-status';
import { SEED_APPLICANTS } from '../src/database/seed/applicants';

/** Whole years between two `YYYY-MM-DD` dates (age on a given day), computed from the date parts only. */
export function ageOn(birthDate: string, onDate: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [y, m, d] = onDate.split('-').map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

export const MARIA_ID = SEED_APPLICANTS[0].id;

/** The seeded staff user's id and role, by username. */
export async function staffUser(db: DataSource | EntityManager, username: string): Promise<{ id: string; role: 'LOAN_OFFICER' | 'APPROVER' | 'LOAN_OPERATIONS' }> {
  const rows = (await db.query('SELECT id, role FROM staff_user WHERE username = $1', [username])) as { id: string; role: 'LOAN_OFFICER' | 'APPROVER' | 'LOAN_OPERATIONS' }[];
  if (rows.length !== 1) throw new Error(`No seeded staff user ${username}`);
  return rows[0];
}

/**
 * Test setup only: a case placed directly in `status` by SQL, bypassing the API
 * and the state machine, so transitions from every status can be tested.
 * Writes no history entry.
 */
export async function insertCaseInStatus(db: DataSource, status: CaseStatus, createdBy: string): Promise<string> {
  const rows = (await db.query(
    `INSERT INTO loan_case (status, product_code, product_config_version, applicant_id, amount_centavos, tenor_months,
       declared_monthly_income_centavos, created_by, idempotency_key)
     VALUES ($1, 'PL', 'v1', $2, 15000000, 24, 8500000, $3, $4) RETURNING id`,
    [status, MARIA_ID, createdBy, `test-${randomUUID()}`],
  )) as { id: string }[];
  return rows[0].id;
}

export async function caseStatus(db: DataSource, caseId: string): Promise<CaseStatus> {
  const rows = (await db.query('SELECT status FROM loan_case WHERE id = $1', [caseId])) as { status: CaseStatus }[];
  return rows[0].status;
}

export interface HistoryRow {
  id: string;
  actor_id: string;
  actor_role: string;
  action: string;
  from_status: CaseStatus | null;
  to_status: CaseStatus;
  request_id: string;
}

export async function caseHistory(db: DataSource, caseId: string): Promise<HistoryRow[]> {
  return (await db.query(
    'SELECT id, actor_id, actor_role, action, from_status, to_status, request_id FROM case_history WHERE case_id = $1 ORDER BY id',
    [caseId],
  )) as HistoryRow[];
}

/** Row counts used to prove that a refused request saved nothing. */
export async function caseCounts(db: DataSource): Promise<{ cases: number; history: number }> {
  const [row] = (await db.query(
    'SELECT (SELECT count(*) FROM loan_case)::int AS cases, (SELECT count(*) FROM case_history)::int AS history',
  )) as { cases: number; history: number }[];
  return row;
}
