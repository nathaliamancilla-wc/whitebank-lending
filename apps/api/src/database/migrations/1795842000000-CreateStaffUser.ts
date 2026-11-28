import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Staff users (design D2). Usernames are stored lower-case and unique. */
export class CreateStaffUser1795842000000 implements MigrationInterface {
  name = 'CreateStaffUser1795842000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TYPE staff_role AS ENUM ('LOAN_OFFICER', 'APPROVER', 'LOAN_OPERATIONS')`);
    await q.query(`
      CREATE TABLE staff_user (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        username varchar(64) NOT NULL,
        display_name varchar(128) NOT NULL,
        role staff_role NOT NULL,
        password_hash varchar(255) NOT NULL,
        authority_centavos bigint NULL,
        allowed_grades text[] NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_staff_user_username UNIQUE (username),
        CONSTRAINT ck_staff_user_username_lower CHECK (username = lower(username)),
        CONSTRAINT ck_staff_user_authority_non_negative CHECK (authority_centavos IS NULL OR authority_centavos >= 0)
      )
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE staff_user`);
    await q.query(`DROP TYPE staff_role`);
  }
}
