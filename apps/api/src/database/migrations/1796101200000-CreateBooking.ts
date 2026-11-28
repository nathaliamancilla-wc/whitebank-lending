import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Every append-only table of this migration (add-booking design D2, D3). */
const NEW_APPEND_ONLY = [
  'offer_acceptance',
  'booking_preparation',
  'booking_check',
  'loan_account',
  'loan_schedule_row',
  'disbursement',
  'booking_attempt',
] as const;

/** Earlier append-only tables, which have row triggers but no TRUNCATE trigger (A-36). */
const EXISTING_APPEND_ONLY = ['case_history', 'decision_record'] as const;

/**
 * Offer acceptance, maker-checker booking, loan accounts with schedules,
 * disbursements and booking attempts (add-booking design D2), all append-only,
 * plus TRUNCATE protection for every append-only table (design D3, A-36).
 *
 * The trigger function uses CREATE OR REPLACE because `db:reset` keeps
 * functions (TypeORM's dropDatabase drops only tables, views and enum types).
 * Money is BIGINT centavos and rates are basis points (ADR-001 R1, R2).
 */
export class CreateBooking1796101200000 implements MigrationInterface {
  name = 'CreateBooking1796101200000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TYPE booking_check_outcome AS ENUM ('APPROVED', 'REJECTED')`);
    await q.query(`CREATE TYPE booking_attempt_kind AS ENUM ('BOOKING', 'DISBURSEMENT')`);
    await q.query(`CREATE TYPE booking_attempt_outcome AS ENUM ('SUCCEEDED', 'FAILED')`);
    await q.query(`CREATE TYPE provider_failure AS ENUM ('outage', 'timeout', 'malformed')`);

    await q.query(`
      CREATE TABLE offer_acceptance (
        case_id uuid PRIMARY KEY REFERENCES loan_case (id),
        amount_centavos bigint NOT NULL CHECK (amount_centavos > 0),
        tenor_months smallint NOT NULL CHECK (tenor_months > 0),
        grade char(1) NOT NULL,
        monthly_rate_bp smallint NOT NULL CHECK (monthly_rate_bp > 0),
        interest_centavos bigint NOT NULL CHECK (interest_centavos >= 0),
        total_repayable_centavos bigint NOT NULL,
        esign_key varchar(64) NOT NULL UNIQUE,
        envelope_id varchar(64) NOT NULL,
        signed_at timestamptz NOT NULL,
        recorded_by uuid NOT NULL REFERENCES staff_user (id),
        request_id varchar(64) NOT NULL,
        recorded_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_offer_acceptance_total CHECK (total_repayable_centavos = amount_centavos + interest_centavos)
      )
    `);

    await q.query(`
      CREATE TABLE booking_preparation (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        case_id uuid NOT NULL REFERENCES loan_case (id),
        prepared_by uuid NOT NULL REFERENCES staff_user (id),
        checklist jsonb NOT NULL,
        request_id varchar(64) NOT NULL,
        prepared_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_booking_preparation_maker UNIQUE (id, case_id, prepared_by)
      )
    `);
    await q.query(`CREATE INDEX ix_booking_preparation_case ON booking_preparation (case_id, prepared_at)`);

    // The maker-checker backstop (design D2): the check copies the case and the
    // maker through a composite foreign key, so neither copy can lie, and the
    // CHECK refuses a checker who is the maker. The service answers 403 first.
    await q.query(`
      CREATE TABLE booking_check (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        preparation_id uuid NOT NULL UNIQUE,
        case_id uuid NOT NULL,
        prepared_by uuid NOT NULL,
        checked_by uuid NOT NULL REFERENCES staff_user (id),
        outcome booking_check_outcome NOT NULL,
        reason text NULL,
        request_id varchar(64) NOT NULL,
        checked_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_booking_check_preparation FOREIGN KEY (preparation_id, case_id, prepared_by)
          REFERENCES booking_preparation (id, case_id, prepared_by),
        CONSTRAINT ck_booking_check_not_maker CHECK (checked_by <> prepared_by),
        CONSTRAINT ck_booking_check_reason CHECK ((outcome = 'REJECTED') = (reason IS NOT NULL))
      )
    `);
    await q.query(`CREATE UNIQUE INDEX uq_booking_check_approved_case ON booking_check (case_id) WHERE outcome = 'APPROVED'`);

    await q.query(`
      CREATE TABLE loan_account (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        case_id uuid NOT NULL UNIQUE REFERENCES loan_case (id),
        idempotency_key varchar(64) NOT NULL UNIQUE,
        account_number varchar(64) NOT NULL UNIQUE,
        principal_centavos bigint NOT NULL CHECK (principal_centavos > 0),
        interest_centavos bigint NOT NULL CHECK (interest_centavos >= 0),
        total_centavos bigint NOT NULL,
        monthly_rate_bp smallint NOT NULL,
        tenor_months smallint NOT NULL CHECK (tenor_months > 0),
        booking_date date NOT NULL,
        request_id varchar(64) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_loan_account_total CHECK (total_centavos = principal_centavos + interest_centavos)
      )
    `);

    await q.query(`
      CREATE TABLE loan_schedule_row (
        loan_account_id uuid NOT NULL REFERENCES loan_account (id),
        installment_number smallint NOT NULL CHECK (installment_number > 0),
        due_date date NOT NULL,
        principal_centavos bigint NOT NULL CHECK (principal_centavos >= 0),
        interest_centavos bigint NOT NULL CHECK (interest_centavos >= 0),
        total_centavos bigint NOT NULL,
        PRIMARY KEY (loan_account_id, installment_number),
        CONSTRAINT ck_loan_schedule_row_total CHECK (total_centavos = principal_centavos + interest_centavos)
      )
    `);

    await q.query(`
      CREATE TABLE disbursement (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        case_id uuid NOT NULL UNIQUE REFERENCES loan_case (id),
        loan_account_id uuid NOT NULL UNIQUE REFERENCES loan_account (id),
        idempotency_key varchar(64) NOT NULL UNIQUE,
        reference varchar(64) NOT NULL UNIQUE,
        amount_centavos bigint NOT NULL CHECK (amount_centavos > 0),
        disbursed_at timestamptz NOT NULL,
        request_id varchar(64) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await q.query(`
      CREATE TABLE booking_attempt (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        case_id uuid NOT NULL REFERENCES loan_case (id),
        kind booking_attempt_kind NOT NULL,
        idempotency_key varchar(64) NOT NULL,
        outcome booking_attempt_outcome NOT NULL,
        failure_reason provider_failure NULL,
        actor_id uuid NOT NULL REFERENCES staff_user (id),
        actor_role staff_role NOT NULL,
        request_id varchar(64) NOT NULL,
        attempted_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_booking_attempt_reason CHECK ((outcome = 'FAILED') = (failure_reason IS NOT NULL))
      )
    `);
    await q.query(`CREATE INDEX ix_booking_attempt_case ON booking_attempt (case_id, id)`);

    await q.query(`
      CREATE OR REPLACE FUNCTION refuse_append_only_change() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
      END;
      $$
    `);
    for (const t of NEW_APPEND_ONLY) {
      await q.query(`CREATE TRIGGER trg_${t}_append_only BEFORE UPDATE OR DELETE ON ${t} FOR EACH ROW EXECUTE FUNCTION refuse_append_only_change()`);
    }
    for (const t of [...NEW_APPEND_ONLY, ...EXISTING_APPEND_ONLY]) {
      await q.query(`CREATE TRIGGER trg_${t}_no_truncate BEFORE TRUNCATE ON ${t} FOR EACH STATEMENT EXECUTE FUNCTION refuse_append_only_change()`);
    }
  }

  async down(q: QueryRunner): Promise<void> {
    for (const t of EXISTING_APPEND_ONLY) await q.query(`DROP TRIGGER trg_${t}_no_truncate ON ${t}`);
    for (const t of [...NEW_APPEND_ONLY].reverse()) await q.query(`DROP TABLE ${t}`);
    await q.query(`DROP FUNCTION refuse_append_only_change()`);
    await q.query(`DROP TYPE provider_failure`);
    await q.query(`DROP TYPE booking_attempt_outcome`);
    await q.query(`DROP TYPE booking_attempt_kind`);
    await q.query(`DROP TYPE booking_check_outcome`);
  }
}
