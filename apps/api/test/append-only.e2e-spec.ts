import type { DataSource } from 'typeorm';
import { insertCaseInStatus, staffUser } from './cases';
import { openTestDataSource, resetTestDatabase } from './db';

/**
 * Database-level protections of add-booking (design D2, D3; A-36): TRUNCATE
 * refused on append-only tables, one loan account and one disbursement per
 * case, and the maker-checker backstop. Direct SQL, no API.
 */

let db: DataSource;

beforeAll(async () => {
  await resetTestDatabase();
  db = await openTestDataSource();
});

afterAll(async () => {
  await db.destroy();
});

async function count(table: string, caseId: string): Promise<number> {
  const [{ n }] = (await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE case_id = $1`, [caseId])) as { n: number }[];
  return n;
}

async function addHistory(caseId: string, actorId: string): Promise<void> {
  await db.query(
    `INSERT INTO case_history (case_id, actor_id, actor_role, action, from_status, to_status, request_id)
     VALUES ($1, $2, 'LOAN_OFFICER', 'APPLICATION_SUBMITTED', NULL, 'SUBMITTED', 'req-append-only')`,
    [caseId, actorId],
  );
}

/** A loan account (and optionally its disbursement) inserted by SQL for a case. */
async function addAccount(caseId: string, suffix: string): Promise<string> {
  const [{ id }] = (await db.query(
    `INSERT INTO loan_account (case_id, idempotency_key, account_number, principal_centavos, interest_centavos, total_centavos,
       monthly_rate_bp, tenor_months, booking_date, request_id)
     VALUES ($1, $2, $3, 15000000, 4320000, 19320000, 120, 24, '2026-11-28', 'req-append-only') RETURNING id`,
    [caseId, `book-${caseId}${suffix}`, `SIM-PL-${caseId}${suffix}`],
  )) as { id: string }[];
  return id;
}

async function addDisbursement(caseId: string, accountId: string, suffix: string): Promise<void> {
  await db.query(
    `INSERT INTO disbursement (case_id, loan_account_id, idempotency_key, reference, amount_centavos, disbursed_at, request_id)
     VALUES ($1, $2, $3, $4, 15000000, now(), 'req-append-only')`,
    [caseId, accountId, `disburse-${caseId}${suffix}`, `SIM-DSB-${caseId}${suffix}`],
  );
}

describe('append-only tables refuse TRUNCATE', () => {
  it('B6: the history cannot be truncated', async () => {
    const paolo = await staffUser(db, 'paolo.tan');
    const caseId = await insertCaseInStatus(db, 'SUBMITTED', paolo.id);
    await addHistory(caseId, paolo.id);

    await expect(db.query('TRUNCATE case_history')).rejects.toThrow('case_history is append-only');
    // CASCADE reaches every table that references loan_case; which trigger fires first is not promised (design D3).
    await expect(db.query('TRUNCATE loan_case CASCADE')).rejects.toThrow(/\w+ is append-only/);

    expect(await count('case_history', caseId)).toBe(1);
    const [{ n }] = (await db.query('SELECT count(*)::int AS n FROM loan_case WHERE id = $1', [caseId])) as { n: number }[];
    expect(n).toBe(1);
  });

  it('D8: decision records cannot be truncated', async () => {
    const paolo = await staffUser(db, 'paolo.tan');
    const caseId = await insertCaseInStatus(db, 'REFERRED', paolo.id);
    await db.query(
      `INSERT INTO decision_record (case_id, ruleset_version, scorecard_version, inputs, rule_results, outcome, reason_codes, request_id)
       VALUES ($1, 'ruleset-v1', 'scorecard-v1', '{}', '[]', 'REFERRED', ARRAY['BUREAU_UNAVAILABLE'], 'req-append-only')`,
      [caseId],
    );

    await expect(db.query('TRUNCATE decision_record')).rejects.toThrow('decision_record is append-only');
    expect(await count('decision_record', caseId)).toBe(1);
  });
});

describe('one account and one disbursement per case', () => {
  it('B4: the database refuses a second account or disbursement', async () => {
    const paolo = await staffUser(db, 'paolo.tan');
    const caseId = await insertCaseInStatus(db, 'DISBURSED', paolo.id);
    const accountId = await addAccount(caseId, '');
    await addDisbursement(caseId, accountId, '');

    // Different keys and numbers, so only the one-per-case rule can refuse them.
    await expect(addAccount(caseId, '-again')).rejects.toThrow(/unique|duplicate/i);
    const otherCase = await insertCaseInStatus(db, 'BOOKED', paolo.id);
    const otherAccount = await addAccount(otherCase, '');
    await expect(addDisbursement(caseId, otherAccount, '-again')).rejects.toThrow(/unique|duplicate/i);

    expect(await count('loan_account', caseId)).toBe(1);
    expect(await count('disbursement', caseId)).toBe(1);
  });
});

describe('maker-checker backstop (design D2)', () => {
  it('R5: the database refuses a checker who is the maker, or a check that misstates its preparation', async () => {
    const paolo = await staffUser(db, 'paolo.tan');
    const marco = await staffUser(db, 'marco.bautista');
    const ella = await staffUser(db, 'ella.reyes');
    const caseId = await insertCaseInStatus(db, 'PENDING_BOOKING_CHECK', paolo.id);
    const otherCase = await insertCaseInStatus(db, 'PENDING_BOOKING_CHECK', paolo.id);
    const [{ id: prep }] = (await db.query(
      `INSERT INTO booking_preparation (case_id, prepared_by, checklist, request_id) VALUES ($1, $2, '[]', 'req') RETURNING id`,
      [caseId, marco.id],
    )) as { id: string }[];

    const check = (caseIdCopy: string, preparedBy: string, checkedBy: string) =>
      db.query(
        `INSERT INTO booking_check (preparation_id, case_id, prepared_by, checked_by, outcome, request_id)
         VALUES ($1, $2, $3, $4, 'APPROVED', 'req')`,
        [prep, caseIdCopy, preparedBy, checkedBy],
      );

    await expect(check(caseId, marco.id, marco.id)).rejects.toThrow(/ck_booking_check_not_maker/);
    // Claims Ella prepared it, so Marco could check: the composite foreign key refuses the false copy.
    await expect(check(caseId, ella.id, marco.id)).rejects.toThrow(/fk_booking_check_preparation/);
    await expect(check(otherCase, marco.id, ella.id)).rejects.toThrow(/fk_booking_check_preparation/);

    expect(await count('booking_check', caseId)).toBe(0);
    await check(caseId, marco.id, ella.id); // the honest check is accepted
    expect(await count('booking_check', caseId)).toBe(1);
  });
});

/** A recommendation inserted by SQL (add-referral-approval design D2). */
async function addRecommendation(caseId: string, by: string, kind = 'APPROVE_AS_REQUESTED'): Promise<string> {
  const override = kind !== 'APPROVE_AS_REQUESTED';
  const [{ id }] = (await db.query(
    `INSERT INTO recommendation (case_id, kind, amount_centavos, tenor_months, override_reason, rationale, recommended_by, request_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'req-append-only') RETURNING id`,
    [caseId, kind, kind === 'DECLINE' ? null : 15000000, kind === 'DECLINE' ? null : 24, override ? 'OTHER' : null, override ? 'Test rationale' : null, by],
  )) as { id: string }[];
  return id;
}

async function insertDecision(rec: { id: string; caseId: string; recommendedBy: string | null }, decidedBy: string | null): Promise<void> {
  await db.query(
    `INSERT INTO referral_decision (recommendation_id, case_id, recommended_by, decided_by, outcome, amount_centavos, tenor_months, grade, request_id)
     VALUES ($1, $2, $3, $4, 'APPROVED', 15000000, 24, 'B', 'req-append-only')`,
    [rec.id, rec.caseId, rec.recommendedBy, decidedBy],
  );
}

describe('referral review backstops (add-referral-approval design D2)', () => {
  it('R5: the database refuses a decision by the recommender', async () => {
    const paolo = await staffUser(db, 'paolo.tan');
    const andrea = await staffUser(db, 'andrea.lim');
    const rina = await staffUser(db, 'rina.aquino');
    const caseId = await insertCaseInStatus(db, 'PENDING_APPROVAL', paolo.id);
    const otherCase = await insertCaseInStatus(db, 'PENDING_APPROVAL', paolo.id);
    const recId = await addRecommendation(caseId, paolo.id);

    // The decider is the recommender.
    await expect(insertDecision({ id: recId, caseId, recommendedBy: paolo.id }, paolo.id)).rejects.toThrow(/ck_referral_decision_not_recommender/);
    // The copy of the recommender lies (Andrea did not recommend): the composite foreign key refuses it.
    await expect(insertDecision({ id: recId, caseId, recommendedBy: andrea.id }, rina.id)).rejects.toThrow(/fk_referral_decision_recommendation/);
    // The copy of the case lies.
    await expect(insertDecision({ id: recId, caseId: otherCase, recommendedBy: paolo.id }, rina.id)).rejects.toThrow(/fk_referral_decision_recommendation/);
    // NULL key columns cannot slip past the composite key or the CHECK.
    await expect(insertDecision({ id: recId, caseId, recommendedBy: null }, rina.id)).rejects.toThrow(/null value in column "recommended_by"/);
    await expect(insertDecision({ id: recId, caseId, recommendedBy: paolo.id }, null)).rejects.toThrow(/null value in column "decided_by"/);

    expect(await count('referral_decision', caseId)).toBe(0);
    expect(await count('referral_decision', otherCase)).toBe(0);
  });

  it('V2: the database refuses a recommendation whose terms or override do not match its kind', async () => {
    const paolo = await staffUser(db, 'paolo.tan');
    const caseId = await insertCaseInStatus(db, 'PENDING_APPROVAL', paolo.id);
    const insert = (kind: string, amount: number | null, tenor: number | null, reason: string | null, rationale: string | null) =>
      db.query(
        `INSERT INTO recommendation (case_id, kind, amount_centavos, tenor_months, override_reason, rationale, recommended_by, request_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'req-append-only')`,
        [caseId, kind, amount, tenor, reason, rationale, paolo.id],
      );

    await expect(insert('COUNTER_OFFER', 12000000, null, 'OTHER', 'x')).rejects.toThrow(/ck_recommendation_terms_together/);
    await expect(insert('COUNTER_OFFER', 12000000, 36, 'OTHER', null)).rejects.toThrow(/ck_recommendation_reason_rationale/);
    await expect(insert('DECLINE', 12000000, 36, 'OTHER', 'x')).rejects.toThrow(/ck_recommendation_terms_by_kind/);
    await expect(insert('APPROVE_AS_REQUESTED', 15000000, 24, 'OTHER', 'x')).rejects.toThrow(/ck_recommendation_override_by_kind/);
    expect(await count('recommendation', caseId)).toBe(0);
  });

  it('B7: the database refuses a second recommendation or approver decision for one case', async () => {
    const paolo = await staffUser(db, 'paolo.tan');
    const rina = await staffUser(db, 'rina.aquino');
    const jose = await staffUser(db, 'jose.santos');
    const caseId = await insertCaseInStatus(db, 'PENDING_APPROVAL', paolo.id);
    const recId = await addRecommendation(caseId, paolo.id);
    await expect(addRecommendation(caseId, paolo.id, 'DECLINE')).rejects.toThrow(/duplicate key/);

    await insertDecision({ id: recId, caseId, recommendedBy: paolo.id }, rina.id);
    await expect(insertDecision({ id: recId, caseId, recommendedBy: paolo.id }, jose.id)).rejects.toThrow(/duplicate key/);
    expect(await count('recommendation', caseId)).toBe(1);
    expect(await count('referral_decision', caseId)).toBe(1);
  });
});
