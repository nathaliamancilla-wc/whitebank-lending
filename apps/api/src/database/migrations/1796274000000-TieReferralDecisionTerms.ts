import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Database backstop for referral approvals (add-referral-approval design D14,
 * review round): an approver's APPROVED decision must follow its recommendation
 * (not a decline; the same amount and tenor) and carry the grade of the case's
 * latest decision record; stored amounts are whole pesos (ADR-001). The service
 * already copies these values; this stops a direct SQL write from diverging.
 * No tenor range: product limits belong to product configuration v1, not CHECKs.
 * The function uses CREATE OR REPLACE because `db:reset` keeps functions.
 */
export class TieReferralDecisionTerms1796274000000 implements MigrationInterface {
  name = 'TieReferralDecisionTerms1796274000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE recommendation ADD CONSTRAINT ck_recommendation_whole_pesos CHECK (amount_centavos % 100 = 0)`);
    await q.query(`ALTER TABLE referral_decision ADD CONSTRAINT ck_referral_decision_whole_pesos CHECK (amount_centavos % 100 = 0)`);
    await q.query(`
      CREATE OR REPLACE FUNCTION check_referral_decision_terms() RETURNS trigger
      LANGUAGE plpgsql AS $$
      DECLARE
        rec recommendation%ROWTYPE;
        latest_grade char(1);
      BEGIN
        IF NEW.outcome <> 'APPROVED' THEN
          RETURN NEW;
        END IF;
        SELECT * INTO rec FROM recommendation WHERE id = NEW.recommendation_id;
        SELECT grade INTO latest_grade FROM decision_record WHERE case_id = NEW.case_id ORDER BY decided_at DESC, id DESC LIMIT 1;
        IF rec.id IS NULL
          OR rec.kind = 'DECLINE'
          OR rec.amount_centavos IS DISTINCT FROM NEW.amount_centavos
          OR rec.tenor_months IS DISTINCT FROM NEW.tenor_months
          OR latest_grade IS DISTINCT FROM NEW.grade THEN
          RAISE EXCEPTION 'referral_decision must follow its recommendation';
        END IF;
        RETURN NEW;
      END;
      $$
    `);
    await q.query(
      `CREATE TRIGGER trg_referral_decision_terms BEFORE INSERT ON referral_decision FOR EACH ROW EXECUTE FUNCTION check_referral_decision_terms()`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TRIGGER trg_referral_decision_terms ON referral_decision`);
    await q.query(`DROP FUNCTION check_referral_decision_terms()`);
    await q.query(`ALTER TABLE referral_decision DROP CONSTRAINT ck_referral_decision_whole_pesos`);
    await q.query(`ALTER TABLE recommendation DROP CONSTRAINT ck_recommendation_whole_pesos`);
  }
}
