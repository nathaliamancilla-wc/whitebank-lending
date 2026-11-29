import type { DataSource } from 'typeorm';
import { AddTestAdminRole1796360400000 } from '../src/database/migrations/1796360400000-AddTestAdminRole';
import { openTestDataSource, resetTestDatabase } from './db';

/** Migrations that must also undo cleanly (add-simulator-admin design D10, A-69). */

let db: DataSource;

beforeAll(async () => {
  await resetTestDatabase();
  db = await openTestDataSource();
});

afterAll(async () => {
  await db.destroy();
});

const roles = async (run: { query: (sql: string) => Promise<unknown> }) =>
  ((await run.query(`SELECT unnest(enum_range(NULL::staff_role))::text AS role`)) as { role: string }[]).map((r) => r.role);

describe('AddTestAdminRole', () => {
  it("R1: the testing role's migration can be undone only without a testing account", async () => {
    expect(await roles(db)).toEqual(['LOAN_OFFICER', 'APPROVER', 'LOAN_OPERATIONS', 'TEST_ADMIN']);
    const migration = new AddTestAdminRole1796360400000();
    const qr = db.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      // Refused while the seeded testing account still holds the role.
      await expect(migration.down(qr)).rejects.toThrow('Cannot remove the TEST_ADMIN role: staff_user.role still uses it');
      expect(await roles(qr)).toContain('TEST_ADMIN');

      // Without it, the type is re-created with the three staff roles and every column is cast.
      await qr.query(`DELETE FROM staff_user WHERE username = 'test.admin'`);
      await migration.down(qr);
      expect(await roles(qr)).toEqual(['LOAN_OFFICER', 'APPROVER', 'LOAN_OPERATIONS']);
      const columns = (await qr.query(
        `SELECT table_name, column_name FROM information_schema.columns WHERE udt_name = 'staff_role' ORDER BY table_name`,
      )) as { table_name: string; column_name: string }[];
      expect(columns).toEqual([
        { table_name: 'booking_attempt', column_name: 'actor_role' },
        { table_name: 'case_history', column_name: 'actor_role' },
        { table_name: 'staff_user', column_name: 'role' },
      ]);
    } finally {
      await qr.rollbackTransaction();
      await qr.release();
    }
    // Rolled back: the test database is as it was.
    expect(await roles(db)).toEqual(['LOAN_OFFICER', 'APPROVER', 'LOAN_OPERATIONS', 'TEST_ADMIN']);
  });
});
