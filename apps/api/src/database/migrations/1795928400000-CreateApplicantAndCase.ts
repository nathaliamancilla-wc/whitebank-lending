import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Applicants, loan cases and their append-only history (add-loan-application
 * design D3).
 *
 * `db:reset` (TypeORM `dropDatabase`) drops tables and enum types but keeps
 * standalone sequences and functions. So the case number is an identity column
 * (its sequence belongs to the table) and the trigger function uses
 * `CREATE OR REPLACE`.
 */
export class CreateApplicantAndCase1795928400000 implements MigrationInterface {
  name = 'CreateApplicantAndCase1795928400000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE applicant (
        id uuid PRIMARY KEY,
        full_name varchar(128) NOT NULL,
        birth_date date NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await q.query(`
      CREATE TYPE case_status AS ENUM (
        'SUBMITTED', 'AUTO_DECLINED', 'REFERRED', 'PENDING_APPROVAL', 'APPROVED', 'DECLINED',
        'SIGNED', 'OFFER_DECLINED', 'PENDING_BOOKING_CHECK', 'BOOKED', 'BOOKING_FAILED',
        'DISBURSED', 'DISBURSEMENT_FAILED'
      )
    `);
    // Product limits are not CHECKs: they belong to product configuration v1 and
    // are enforced by the API. The database only refuses impossible values.
    await q.query(`
      CREATE TABLE loan_case (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        case_number bigint GENERATED ALWAYS AS IDENTITY,
        status case_status NOT NULL,
        product_code varchar(16) NOT NULL,
        product_config_version varchar(16) NOT NULL,
        applicant_id uuid NOT NULL REFERENCES applicant (id),
        amount_centavos bigint NOT NULL,
        tenor_months smallint NOT NULL,
        declared_monthly_income_centavos bigint NOT NULL,
        created_by uuid NOT NULL REFERENCES staff_user (id),
        idempotency_key varchar(64) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_loan_case_case_number UNIQUE (case_number),
        CONSTRAINT uq_loan_case_creator_idempotency_key UNIQUE (created_by, idempotency_key),
        CONSTRAINT ck_loan_case_amount_positive CHECK (amount_centavos > 0),
        CONSTRAINT ck_loan_case_tenor_positive CHECK (tenor_months > 0),
        CONSTRAINT ck_loan_case_income_positive CHECK (declared_monthly_income_centavos > 0)
      )
    `);
    await q.query(`CREATE INDEX ix_loan_case_created_by_created_at ON loan_case (created_by, created_at DESC)`);
    await q.query(`
      CREATE TABLE case_history (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        case_id uuid NOT NULL REFERENCES loan_case (id),
        actor_id uuid NOT NULL REFERENCES staff_user (id),
        actor_role staff_role NOT NULL,
        action varchar(64) NOT NULL,
        from_status case_status NULL,
        to_status case_status NOT NULL,
        request_id varchar(64) NOT NULL,
        occurred_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await q.query(`CREATE INDEX ix_case_history_case_id ON case_history (case_id, id)`);
    // Append-only (assumption A-22): no update or delete, from the app or a SQL session.
    await q.query(`
      CREATE OR REPLACE FUNCTION case_history_append_only() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'case_history is append-only';
      END;
      $$
    `);
    await q.query(`
      CREATE TRIGGER trg_case_history_append_only
      BEFORE UPDATE OR DELETE ON case_history
      FOR EACH ROW EXECUTE FUNCTION case_history_append_only()
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TRIGGER trg_case_history_append_only ON case_history`);
    await q.query(`DROP FUNCTION case_history_append_only()`);
    await q.query(`DROP TABLE case_history`);
    await q.query(`DROP TABLE loan_case`);
    await q.query(`DROP TYPE case_status`);
    await q.query(`DROP TABLE applicant`);
  }
}
