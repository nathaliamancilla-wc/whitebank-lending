import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Append-only decision records (add-credit-decision design D5, ADR-004 R3-R4).
 * The trigger function uses CREATE OR REPLACE because `db:reset` keeps
 * functions (TypeORM's dropDatabase drops only tables, views and enum types).
 */
export class CreateDecisionRecord1796014800000 implements MigrationInterface {
  name = 'CreateDecisionRecord1796014800000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TYPE decision_outcome AS ENUM ('AUTO_APPROVED', 'REFERRED', 'AUTO_DECLINED')`);
    await q.query(`
      CREATE TABLE decision_record (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        case_id uuid NOT NULL REFERENCES loan_case (id),
        ruleset_version varchar(32) NOT NULL,
        scorecard_version varchar(32) NOT NULL,
        inputs jsonb NOT NULL,
        rule_results jsonb NOT NULL,
        dti_numerator bigint NULL,
        dti_denominator bigint NULL,
        score smallint NULL,
        grade char(1) NULL,
        outcome decision_outcome NOT NULL,
        reason_codes text[] NOT NULL,
        request_id varchar(64) NOT NULL,
        decided_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_decision_record_dti_pair CHECK ((dti_numerator IS NULL) = (dti_denominator IS NULL)),
        CONSTRAINT ck_decision_record_score_grade CHECK ((score IS NULL) = (grade IS NULL))
      )
    `);
    await q.query(`CREATE INDEX ix_decision_record_case_decided ON decision_record (case_id, decided_at)`);
    await q.query(`
      CREATE OR REPLACE FUNCTION decision_record_append_only() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'decision_record is append-only';
      END;
      $$
    `);
    await q.query(`
      CREATE TRIGGER trg_decision_record_append_only
      BEFORE UPDATE OR DELETE ON decision_record
      FOR EACH ROW EXECUTE FUNCTION decision_record_append_only()
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TRIGGER trg_decision_record_append_only ON decision_record`);
    await q.query(`DROP FUNCTION decision_record_append_only()`);
    await q.query(`DROP TABLE decision_record`);
    await q.query(`DROP TYPE decision_outcome`);
  }
}
