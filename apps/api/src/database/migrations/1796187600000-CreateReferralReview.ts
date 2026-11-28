import type { MigrationInterface, QueryRunner } from 'typeorm';

const APPEND_ONLY = ['recommendation', 'referral_decision'] as const;

/**
 * Referral review (add-referral-approval design D2): the officer's
 * recommendation and the approver's decision, both append-only (row and
 * TRUNCATE triggers, A-36). `referral_decision` copies the case and the
 * recommender through a composite foreign key and refuses a decider who is
 * the recommender (R5 backstop; the service answers 403 first). The key
 * columns are NOT NULL because a MATCH SIMPLE composite key is skipped when
 * any column is NULL. Money is BIGINT centavos (ADR-001 R1).
 * `refuse_append_only_change()` comes from CreateBooking.
 */
export class CreateReferralReview1796187600000 implements MigrationInterface {
  name = 'CreateReferralReview1796187600000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TYPE recommendation_kind AS ENUM ('APPROVE_AS_REQUESTED', 'COUNTER_OFFER', 'DECLINE')`);
    await q.query(`CREATE TYPE override_reason AS ENUM ('INCOME_NOT_SUFFICIENT', 'THIN_FILE_REDUCE_EXPOSURE', 'POLICY_EXCEPTION', 'OTHER')`);
    await q.query(`CREATE TYPE referral_outcome AS ENUM ('APPROVED', 'DECLINED')`);

    await q.query(`
      CREATE TABLE recommendation (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        case_id uuid NOT NULL UNIQUE REFERENCES loan_case (id),
        kind recommendation_kind NOT NULL,
        amount_centavos bigint NULL CHECK (amount_centavos > 0),
        tenor_months smallint NULL CHECK (tenor_months > 0),
        override_reason override_reason NULL,
        rationale text NULL CHECK (char_length(rationale) BETWEEN 1 AND 500),
        recommended_by uuid NOT NULL REFERENCES staff_user (id),
        request_id varchar(64) NOT NULL,
        recommended_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_recommendation_terms_by_kind CHECK ((kind = 'DECLINE') = (amount_centavos IS NULL)),
        CONSTRAINT ck_recommendation_terms_together CHECK ((amount_centavos IS NULL) = (tenor_months IS NULL)),
        CONSTRAINT ck_recommendation_override_by_kind CHECK ((kind = 'APPROVE_AS_REQUESTED') = (override_reason IS NULL)),
        CONSTRAINT ck_recommendation_reason_rationale CHECK ((override_reason IS NULL) = (rationale IS NULL)),
        CONSTRAINT uq_recommendation_recommender UNIQUE (id, case_id, recommended_by)
      )
    `);

    await q.query(`
      CREATE TABLE referral_decision (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        recommendation_id uuid NOT NULL UNIQUE,
        case_id uuid NOT NULL UNIQUE,
        recommended_by uuid NOT NULL,
        decided_by uuid NOT NULL REFERENCES staff_user (id),
        outcome referral_outcome NOT NULL,
        amount_centavos bigint NULL CHECK (amount_centavos > 0),
        tenor_months smallint NULL CHECK (tenor_months > 0),
        grade char(1) NULL CHECK (grade IN ('A', 'B', 'C')),
        reason text NULL CHECK (char_length(reason) BETWEEN 1 AND 500),
        request_id varchar(64) NOT NULL,
        decided_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_referral_decision_recommendation FOREIGN KEY (recommendation_id, case_id, recommended_by)
          REFERENCES recommendation (id, case_id, recommended_by),
        CONSTRAINT ck_referral_decision_not_recommender CHECK (decided_by <> recommended_by),
        CONSTRAINT ck_referral_decision_approved CHECK (
          (outcome = 'APPROVED') = (amount_centavos IS NOT NULL AND tenor_months IS NOT NULL AND grade IS NOT NULL AND reason IS NULL)
        ),
        CONSTRAINT ck_referral_decision_declined CHECK (
          (outcome = 'DECLINED') = (reason IS NOT NULL AND amount_centavos IS NULL AND tenor_months IS NULL AND grade IS NULL)
        )
      )
    `);

    for (const t of APPEND_ONLY) {
      await q.query(`CREATE TRIGGER trg_${t}_append_only BEFORE UPDATE OR DELETE ON ${t} FOR EACH ROW EXECUTE FUNCTION refuse_append_only_change()`);
      await q.query(`CREATE TRIGGER trg_${t}_no_truncate BEFORE TRUNCATE ON ${t} FOR EACH STATEMENT EXECUTE FUNCTION refuse_append_only_change()`);
    }
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE referral_decision`);
    await q.query(`DROP TABLE recommendation`);
    await q.query(`DROP TYPE referral_outcome`);
    await q.query(`DROP TYPE override_reason`);
    await q.query(`DROP TYPE recommendation_kind`);
  }
}
