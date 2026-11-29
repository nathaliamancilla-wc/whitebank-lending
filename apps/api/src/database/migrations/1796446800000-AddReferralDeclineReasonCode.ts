import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The approver's decline reason code (align-with-brief design D2, A-72). A
 * nullable column with no default, so no existing row is rewritten and the
 * append-only row triggers (UPDATE/DELETE) never fire. The check is NOT VALID:
 * declines stored before this change keep no code, and every new row must
 * carry a code exactly when it is a decline. `down` refuses while any row holds
 * a code: dropping the column would erase approvers' codes from an append-only
 * table (corrected before merge under A-69, after code review).
 */
export class AddReferralDeclineReasonCode1796446800000 implements MigrationInterface {
  name = 'AddReferralDeclineReasonCode1796446800000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TYPE decline_reason AS ENUM ('CAPACITY_TO_REPAY', 'CREDIT_HISTORY', 'INSUFFICIENT_INFORMATION', 'OUTSIDE_POLICY', 'OTHER')`);
    await q.query(`ALTER TABLE referral_decision ADD COLUMN reason_code decline_reason NULL`);
    await q.query(
      `ALTER TABLE referral_decision ADD CONSTRAINT ck_referral_decision_reason_code CHECK ((outcome = 'DECLINED') = (reason_code IS NOT NULL)) NOT VALID`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    // Lock first so no coded decline can be committed between the count and the DROP.
    await q.query(`LOCK TABLE referral_decision IN ACCESS EXCLUSIVE MODE`);
    const [{ n }] = (await q.query(`SELECT count(*)::int AS n FROM referral_decision WHERE reason_code IS NOT NULL`)) as { n: number }[];
    if (n > 0) {
      throw new Error(
        `Cannot remove decline reason codes: ${n} referral_decision row(s) hold one. The rows are append-only, so only db:reset goes back past this migration.`,
      );
    }
    await q.query(`ALTER TABLE referral_decision DROP CONSTRAINT ck_referral_decision_reason_code`);
    await q.query(`ALTER TABLE referral_decision DROP COLUMN reason_code`);
    await q.query(`DROP TYPE decline_reason`);
  }
}
