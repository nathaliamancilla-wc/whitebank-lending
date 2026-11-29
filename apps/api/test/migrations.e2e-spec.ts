import type { DataSource } from 'typeorm';
import { AddTestAdminRole1796360400000 } from '../src/database/migrations/1796360400000-AddTestAdminRole';
import { AddReferralDeclineReasonCode1796446800000 } from '../src/database/migrations/1796446800000-AddReferralDeclineReasonCode';
import { openTestDataSource, resetTestDatabase } from './db';

/** Migrations that must also undo cleanly (add-simulator-admin design D10, A-69; align-with-brief design D2). */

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

describe('AddReferralDeclineReasonCode', () => {
  const column = async (run: { query: (sql: string) => Promise<unknown> }) =>
    ((await run.query(`SELECT udt_name FROM information_schema.columns WHERE table_name = 'referral_decision' AND column_name = 'reason_code'`)) as {
      udt_name: string;
    }[]).map((r) => r.udt_name);
  const check = async (run: { query: (sql: string) => Promise<unknown> }) =>
    (await run.query(`SELECT convalidated FROM pg_constraint WHERE conname = 'ck_referral_decision_reason_code'`)) as { convalidated: boolean }[];

  it('B5: the decline reason code migration undoes and redoes cleanly', async () => {
    expect(await column(db)).toEqual(['decline_reason']);
    const migration = new AddReferralDeclineReasonCode1796446800000();
    const qr = db.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      await migration.down(qr);
      expect(await column(qr)).toEqual([]);
      expect(await check(qr)).toEqual([]);
      await migration.up(qr);
      expect(await column(qr)).toEqual(['decline_reason']);
      // NOT VALID: older declines without a code are left alone; new rows are checked (append-only B5 test).
      expect(await check(qr)).toEqual([{ convalidated: false }]);
    } finally {
      await qr.rollbackTransaction();
      await qr.release();
    }
    expect(await column(db)).toEqual(['decline_reason']);
  });
});
