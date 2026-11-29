import type { MigrationInterface, QueryRunner } from 'typeorm';

/** The three columns of type `staff_role`. */
const ROLE_COLUMNS = [
  ['staff_user', 'role'],
  ['case_history_entry', 'actor_role'],
  ['booking_attempt', 'actor_role'],
] as const;

/**
 * The testing role (add-simulator-admin design D1, A-65). PostgreSQL 16 allows
 * ADD VALUE inside a migration's transaction; the seed that uses the value
 * runs later in its own transaction.
 */
export class AddTestAdminRole1796360400000 implements MigrationInterface {
  name = 'AddTestAdminRole1796360400000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TYPE staff_role ADD VALUE IF NOT EXISTS 'TEST_ADMIN'`);
  }

  /**
   * An enum value cannot be dropped, so the type is re-created without it. Refused
   * while any row still holds the role: delete the testing account first.
   */
  async down(q: QueryRunner): Promise<void> {
    for (const [table, column] of ROLE_COLUMNS) {
      const rows = (await q.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${column}::text = 'TEST_ADMIN'`)) as { n: number }[];
      if (rows[0].n > 0) throw new Error(`Cannot remove the TEST_ADMIN role: ${table}.${column} still uses it. Delete the testing account and its rows first.`);
    }
    await q.query(`ALTER TYPE staff_role RENAME TO staff_role_old`);
    await q.query(`CREATE TYPE staff_role AS ENUM ('LOAN_OFFICER', 'APPROVER', 'LOAN_OPERATIONS')`);
    for (const [table, column] of ROLE_COLUMNS) {
      await q.query(`ALTER TABLE ${table} ALTER COLUMN ${column} TYPE staff_role USING ${column}::text::staff_role`);
    }
    await q.query(`DROP TYPE staff_role_old`);
  }
}
