import { type INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { countRows, historyActions, ok, post, readCase, setFault, signedCase, submitCase, submitMaria, withTimeout } from './booking';
import { caseStatus, staffUser } from './cases';
import { openTestDataSource, resetTestDatabase } from './db';
import { cookieFor, createTestApp, expectProblem } from './helpers';
import {
  approveReferral,
  AS_REQUESTED,
  DECLINE_REC,
  declineReferral,
  errorFields,
  forceRecommendation,
  JOEL_COUNTER,
  pendingApproval,
  recommend,
  referredJoel,
  referredMaria400,
} from './referrals';

/** referral-approval spec: review and recommendation (this file's first part), approval and decline (second part). */

let db: DataSource;

beforeAll(async () => {
  await resetTestDatabase();
  db = await openTestDataSource();
});

afterAll(async () => {
  await db.destroy();
});

/** Status, recommendation count and history length, to prove a refused request changed nothing. */
async function snapshot(caseId: string) {
  return { status: await caseStatus(db, caseId), recommendations: await countRows(db, 'recommendation', caseId), history: (await historyActions(db, caseId)).length };
}

describe('referral review and recommendation', () => {
  withTimeout('200');
  let app: INestApplication;
  let paolo: string;
  let admin: string;
  beforeAll(async () => {
    app = await createTestApp();
    paolo = await cookieFor(app, 'paolo.tan');
    admin = await cookieFor(app, 'test.admin'); // Faults are set by the testing account (A-65); staff roles get 403 from /simulators.
  });
  afterAll(async () => {
    await app.close();
  });

  it("V1: the officer sees everything needed to review Joel's referral", async () => {
    const id = await referredJoel(app, paolo);
    const c = ok(await readCase(app, paolo, id));
    expect(c.applicant).toEqual(expect.objectContaining({ fullName: 'Joel Reyes', birthDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }));
    expect([c.amountCentavos, c.tenorMonths, c.declaredMonthlyIncomeCentavos]).toEqual([20_000_000, 36, 4_500_000]);
    expect(c.decision).toEqual(expect.objectContaining({ outcome: 'REFERRED', score: 612, grade: 'C', dtiPercent: '27.2' }));
    expect(c.decision.ruleResults).toHaveLength(4);
    for (const r of c.decision.ruleResults) expect(r.result).toBe('pass');
    expect(c.decision.reasons.map((r: { code: string }) => r.code)).toEqual(['SCORE_GREY_ZONE', 'THIN_FILE']);
    for (const r of c.decision.reasons) expect(r.label).not.toBe(r.code);
    expect(c.referral).toEqual({
      automatedRecommendation: { kind: 'APPROVE_AS_REQUESTED', amountCentavos: 20_000_000, tenorMonths: 36 },
      approvableGrade: true,
      canDecideAgain: false,
      recommendation: null,
      decision: null,
    });
  });

  it('V1: an auto-decided case has no referral part', async () => {
    const maria = await submitMaria(app, paolo);
    const ramon = await submitCase(app, paolo, 'Ramon Cruz', 50_000, 12, 60_000);
    expect([maria.status, ramon.status]).toEqual(['APPROVED', 'AUTO_DECLINED']);
    expect(maria.referral).toBeNull();
    expect(ramon.referral).toBeNull();
  });

  it('V2: approve as requested needs no reason', async () => {
    const id = await referredMaria400(app, paolo);
    const c = ok(await recommend(app, paolo, id, AS_REQUESTED));
    expect(c.status).toBe('PENDING_APPROVAL');
    expect(c.referral.recommendation).toEqual({
      kind: 'APPROVE_AS_REQUESTED',
      amountCentavos: 40_000_000,
      tenorMonths: 24,
      overrideReason: null,
      rationale: null,
      recommendedBy: { id: c.createdBy.id, displayName: 'Paolo Tan' },
      recommendedAt: expect.any(String),
    });
    const last = c.history[c.history.length - 1];
    expect(last).toEqual(
      expect.objectContaining({ action: 'RECOMMENDED_APPROVE_AS_REQUESTED', fromStatus: 'REFERRED', toStatus: 'PENDING_APPROVAL', actor: expect.objectContaining({ displayName: 'Paolo Tan' }) }),
    );
  });

  it('V2: a counter-offer with a reason code and rationale is stored', async () => {
    const id = await referredJoel(app, paolo);
    const c = ok(await recommend(app, paolo, id, JOEL_COUNTER));
    expect(c.status).toBe('PENDING_APPROVAL');
    expect(c.referral.recommendation).toEqual(
      expect.objectContaining({
        kind: 'COUNTER_OFFER',
        amountCentavos: 12_000_000,
        tenorMonths: 36,
        overrideReason: { code: 'THIN_FILE_REDUCE_EXPOSURE', label: 'Thin file: reduce exposure' },
        rationale: 'Thin file: start with a smaller loan',
      }),
    );
    expect(c.history[c.history.length - 1].action).toBe('RECOMMENDED_COUNTER_OFFER');
    // The application itself is unchanged.
    expect(c.amountCentavos).toBe(20_000_000);
  });

  it('V2: a decline recommendation with a reason is stored', async () => {
    const id = await referredJoel(app, paolo);
    const c = ok(await recommend(app, paolo, id, { ...DECLINE_REC, rationale: '  Income does not support the loan  ' }));
    expect(c.status).toBe('PENDING_APPROVAL');
    expect(c.history[c.history.length - 1].action).toBe('RECOMMENDED_DECLINE');
    expect(c.referral.recommendation).toEqual(
      expect.objectContaining({ kind: 'DECLINE', amountCentavos: null, tenorMonths: null, rationale: 'Income does not support the loan' }),
    );
  });

  it('R4: only the creating officer recommends', async () => {
    const id = await referredJoel(app, paolo);
    const before = await snapshot(id);
    const [andrea, rina, marco] = await Promise.all(['andrea.lim', 'rina.aquino', 'marco.bautista'].map((u) => cookieFor(app, u)));
    const a = await recommend(app, andrea, id, AS_REQUESTED);
    expectProblem(a, 404);
    expect(a.body.detail).toBe('Case not found.');
    for (const cookie of [rina, marco]) expectProblem(await recommend(app, cookie, id, AS_REQUESTED), 403);
    expect(await snapshot(id)).toEqual(before);
  });

  it('B7: recommending outside Referred is a conflict', async () => {
    const approved = await submitMaria(app, paolo);
    const recommended = await referredJoel(app, paolo);
    ok(await recommend(app, paolo, recommended, AS_REQUESTED));
    for (const id of [approved.id, recommended]) {
      const before = await snapshot(id);
      expectProblem(await recommend(app, paolo, id, AS_REQUESTED), 409);
      expect(await snapshot(id)).toEqual(before);
    }
  });

  it('B7: two recommendations at once apply once', async () => {
    const id = await referredJoel(app, paolo);
    const results = await Promise.all([recommend(app, paolo, id, AS_REQUESTED), recommend(app, paolo, id, JOEL_COUNTER)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await countRows(db, 'recommendation', id)).toBe(1);
    expect(await historyActions(db, id)).toHaveLength(3);
  });

  it('V2: an override without a reason is refused', async () => {
    const id = await referredJoel(app, paolo);
    const before = await snapshot(id);
    expect(errorFields(await recommend(app, paolo, id, { kind: 'COUNTER_OFFER', amountCentavos: 12_000_000, tenorMonths: 36 }))).toEqual([
      'overrideReasonCode',
      'rationale',
    ]);
    expect(errorFields(await recommend(app, paolo, id, { kind: 'DECLINE', overrideReasonCode: 'OTHER', rationale: '   ' }))).toEqual(['rationale']);
    expect(errorFields(await recommend(app, paolo, id, { kind: 'DECLINE', overrideReasonCode: 'OTHER', rationale: 'x'.repeat(501) }))).toEqual(['rationale']);
    expect(errorFields(await recommend(app, paolo, id, { kind: 'DECLINE', overrideReasonCode: 'NOT_A_CODE', rationale: 'Some reason' }))).toEqual([
      'overrideReasonCode',
    ]);
    expect(await snapshot(id)).toEqual(before);
  });

  it('V2: the rationale limit counts the trimmed text', async () => {
    const id = await referredJoel(app, paolo);
    const text = 'r'.repeat(500);
    const c = ok(await recommend(app, paolo, id, { kind: 'DECLINE', overrideReasonCode: 'OTHER', rationale: `   ${text}  ` }));
    expect(c.status).toBe('PENDING_APPROVAL');
    expect(c.referral.recommendation.rationale).toBe(text);
  });

  it('V2: the rationale limit counts characters as stored', async () => {
    // U+FE0F is a code point PostgreSQL counts but validator.js isLength does not (design D13).
    const fits = 'a\uFE0F'.repeat(250); // 500 code points
    const id = await referredJoel(app, paolo);
    const tooLong = await recommend(app, paolo, id, { kind: 'DECLINE', overrideReasonCode: 'OTHER', rationale: `${fits}b` });
    expect(errorFields(tooLong)).toEqual(['rationale']);
    const c = ok(await recommend(app, paolo, id, { kind: 'DECLINE', overrideReasonCode: 'OTHER', rationale: fits }));
    expect(c.referral.recommendation.rationale).toBe(fits);
  });

  it('V2: approve as requested refuses override fields', async () => {
    const id = await referredJoel(app, paolo);
    const before = await snapshot(id);
    expect(errorFields(await recommend(app, paolo, id, { ...AS_REQUESTED, overrideReasonCode: 'OTHER' }))).toEqual(['overrideReasonCode']);
    expect(errorFields(await recommend(app, paolo, id, { ...AS_REQUESTED, amountCentavos: 12_000_000 }))).toEqual(['amountCentavos']);
    expect(errorFields(await recommend(app, paolo, id, { ...AS_REQUESTED, tenorMonths: 24 }))).toEqual(['tenorMonths']);
    expect(errorFields(await recommend(app, paolo, id, { ...AS_REQUESTED, rationale: 'Looks fine' }))).toEqual(['rationale']);
    // A field sent as null counts as sent (design D3).
    expect(errorFields(await recommend(app, paolo, id, { ...AS_REQUESTED, amountCentavos: null }))).toEqual(['amountCentavos']);
    expect(await snapshot(id)).toEqual(before);
  });

  it('P4: the recommendation takes JSON with known fields only', async () => {
    const id = await referredJoel(app, paolo);
    const before = await snapshot(id);
    const form = await request(app.getHttpServer())
      .post(`/cases/${id}/referral/recommendation`)
      .set('Cookie', paolo)
      .type('form')
      .send('kind=APPROVE_AS_REQUESTED');
    expectProblem(form, 415);
    expect(errorFields(await recommend(app, paolo, id, { ...AS_REQUESTED, approvedBy: 'rina.aquino' }))).toEqual(['approvedBy']);
    expect(errorFields(await recommend(app, paolo, id, {}))).toEqual(['kind']);
    expect(await snapshot(id)).toEqual(before);
  });

  it('V2: counter-offer terms outside the limits are refused', async () => {
    const id = await referredJoel(app, paolo);
    const before = await snapshot(id);
    const counter = (amountCentavos: number | undefined, tenorMonths: number) =>
      recommend(app, paolo, id, { ...JOEL_COUNTER, amountCentavos, tenorMonths });
    const cases: [number | undefined, number, string][] = [
      [20_000_100, 36, 'amountCentavos'], // above the request
      [1_999_900, 36, 'amountCentavos'], // below ₱20,000
      [12_000_050, 36, 'amountCentavos'], // not whole pesos
      [12_000_000, 5, 'tenorMonths'],
      [12_000_000, 37, 'tenorMonths'],
      [20_000_000, 36, 'amountCentavos'], // nothing changed
      [undefined, 36, 'amountCentavos'], // missing
    ];
    for (const [amount, tenor, field] of cases) expect(errorFields(await counter(amount, tenor))).toEqual([field]);
    expect(await snapshot(id)).toEqual(before);
  });

  it('V2: a counter-offer may change only the tenor', async () => {
    const id = await referredJoel(app, paolo);
    const c = ok(await recommend(app, paolo, id, { ...JOEL_COUNTER, amountCentavos: 20_000_000, tenorMonths: 24, overrideReasonCode: 'POLICY_EXCEPTION' }));
    expect(c.status).toBe('PENDING_APPROVAL');
  });

  it('V2: an outage referral without a score can only be recommended for decline', async () => {
    await setFault(app, admin, 'bureau', 'outage');
    const c = await submitMaria(app, paolo);
    await setFault(app, admin, 'bureau', 'none');
    expect(c.status).toBe('REFERRED');
    expect(c.decision).toEqual(expect.objectContaining({ score: null }));
    const before = await snapshot(c.id);
    expectProblem(await recommend(app, paolo, c.id, AS_REQUESTED), 409);
    expectProblem(await recommend(app, paolo, c.id, { ...JOEL_COUNTER, amountCentavos: 10_000_000, tenorMonths: 24 }), 409);
    expect(await snapshot(c.id)).toEqual(before);
    const declined = ok(await recommend(app, paolo, c.id, { kind: 'DECLINE', overrideReasonCode: 'OTHER', rationale: 'Bureau unavailable, cannot assess' }));
    expect(declined.status).toBe('PENDING_APPROVAL');
  });

  it('V2: a grade E referral can only be recommended for decline', async () => {
    await setFault(app, admin, 'kyc-aml', 'outage');
    const c = await submitCase(app, paolo, 'Bea Flores', 50_000, 12, 30_000);
    await setFault(app, admin, 'kyc-aml', 'none');
    expect(c.status).toBe('REFERRED');
    expect(c.decision).toEqual(expect.objectContaining({ score: 530, grade: 'E' }));
    expect((c.referral as { approvableGrade: boolean }).approvableGrade).toBe(false);
    expectProblem(await recommend(app, paolo, c.id, AS_REQUESTED), 409);
    expect(await caseStatus(db, c.id)).toBe('REFERRED');
  });
});

/** Captures what the app writes at warn level (the refusal log lines). */
function captureWarnings(): () => string[] {
  let spy: jest.SpyInstance;
  beforeEach(() => {
    spy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => spy.mockRestore());
  return () => spy.mock.calls.map((args) => args.map(String).join(' '));
}

describe('approval and decline', () => {
  withTimeout('200');
  let app: INestApplication;
  let paolo: string;
  let rina: string;
  let jose: string;
  let marco: string;
  let admin: string;
  const warnings = captureWarnings();
  // Database reset plus parallel bcrypt sign-ins can pass Jest's 5 s hook default on a slow CI runner.
  beforeAll(async () => {
    await resetTestDatabase();
    app = await createTestApp();
    [paolo, rina, jose, marco, admin] = await Promise.all(['paolo.tan', 'rina.aquino', 'jose.santos', 'marco.bautista', 'test.admin'].map((u) => cookieFor(app, u)));
  }, 15_000);
  afterAll(async () => {
    await app.close();
  });

  /** Status, approver decisions and history length, to prove a refused request changed nothing. */
  async function state(caseId: string) {
    return { status: await caseStatus(db, caseId), decisions: await countRows(db, 'referral_decision', caseId), history: (await historyActions(db, caseId)).length };
  }
  const approvalsQueueIds = async (cookie: string): Promise<string[]> =>
    ((await request(app.getHttpServer()).get('/queues/approvals').set('Cookie', cookie).expect(200)).body.items as { id: string }[]).map((i) => i.id);

  it("V3: Rina approves Maria's ₱400,000 referral", async () => {
    const id = await pendingApproval(app, paolo, referredMaria400(app, paolo));
    const c = ok(await approveReferral(app, rina, id));
    expect(c.status).toBe('APPROVED');
    expect(c.referral.decision).toEqual(
      expect.objectContaining({ outcome: 'APPROVED', amountCentavos: 40_000_000, tenorMonths: 24, grade: 'B', reason: null, decidedBy: expect.objectContaining({ displayName: 'Rina Aquino' }) }),
    );
    expect(c.history[c.history.length - 1]).toEqual(
      expect.objectContaining({ action: 'REFERRAL_APPROVED', fromStatus: 'PENDING_APPROVAL', toStatus: 'APPROVED', actor: expect.objectContaining({ displayName: 'Rina Aquino', role: 'APPROVER' }) }),
    );
  });

  it('V3: Jose approves a counter-offer within his authority', async () => {
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo), JOEL_COUNTER);
    const c = ok(await approveReferral(app, jose, id));
    expect(c.status).toBe('APPROVED');
    expect(c.referral.decision).toEqual(expect.objectContaining({ amountCentavos: 12_000_000, tenorMonths: 36, grade: 'C' }));
  });

  it('V3: an amount equal to the authority is within it', async () => {
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo));
    expect(ok(await approveReferral(app, jose, id)).status).toBe('APPROVED');
  });

  it('R2: a loan officer or loan operations cannot approve', async () => {
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo));
    const before = await state(id);
    for (const cookie of [paolo, marco]) {
      for (const res of [await approveReferral(app, cookie, id), await declineReferral(app, cookie, id, 'No')]) {
        expectProblem(res, 403);
        expect(res.body.detail).toBe('Your role does not allow this action.');
      }
    }
    expect(await state(id)).toEqual(before);
  });

  it("V4: Jose cannot approve Maria's ₱400,000 referral", async () => {
    const id = await pendingApproval(app, paolo, referredMaria400(app, paolo));
    const before = await state(id);
    const res = await approveReferral(app, jose, id);
    expectProblem(res, 403);
    expect(res.body.detail).toBe('This amount is above your approval authority. An approver with enough authority must approve it.');
    expect(await state(id)).toEqual(before);
    expect(await approvalsQueueIds(jose)).toContain(id);
    expect(await approvalsQueueIds(rina)).toContain(id);
    expect(ok(await approveReferral(app, rina, id)).status).toBe('APPROVED');
  });

  it('V4: the authority check uses the recommended amount', async () => {
    const id = await pendingApproval(app, paolo, referredMaria400(app, paolo), {
      kind: 'COUNTER_OFFER',
      amountCentavos: 15_000_000,
      tenorMonths: 24,
      overrideReasonCode: 'POLICY_EXCEPTION',
      rationale: 'Start lower',
    });
    expect(ok(await approveReferral(app, jose, id)).status).toBe('APPROVED');
  });

  it('R5: a recommender who is also an approver is refused', async () => {
    const id = await referredJoel(app, paolo);
    await forceRecommendation(db, id, (await staffUser(db, 'rina.aquino')).id);
    const before = await state(id);
    for (const res of [await approveReferral(app, rina, id), await declineReferral(app, rina, id, 'Not mine to decide')]) {
      expectProblem(res, 403);
      expect(res.body.detail).toBe('You recommended this case, so another user must approve or decline it.');
      const lines = warnings().filter((l) => l.includes(res.body.requestId) && l.includes(id));
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain('recommender refused');
      for (const secret of ['Joel', 'Reyes', '20000000', 'Not mine to decide']) expect(lines[0]).not.toContain(secret);
    }
    expect(await state(id)).toEqual(before);
  });

  it('V3: a decline recommendation cannot be approved', async () => {
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo), DECLINE_REC);
    const res = await approveReferral(app, rina, id);
    expectProblem(res, 409);
    expect(res.body.detail).toBe('The officer recommended decline, so this case can only be declined.');
    expect(await caseStatus(db, id)).toBe('PENDING_APPROVAL');
  });

  it('V3: an ungraded case cannot be approved', async () => {
    await setFault(app, admin, 'bureau', 'outage');
    const c = await submitMaria(app, paolo);
    await setFault(app, admin, 'bureau', 'none');
    expect(c.status).toBe('REFERRED');
    await forceRecommendation(db, c.id, (await staffUser(db, 'paolo.tan')).id);
    const res = await approveReferral(app, rina, c.id);
    expectProblem(res, 409);
    expect(res.body.detail).toBe('This case has no approvable grade (A–C), so it can only be declined.');
    expect(await caseStatus(db, c.id)).toBe('PENDING_APPROVAL');
  });

  it("V3: Rina confirms an officer's decline", async () => {
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo), DECLINE_REC);
    const c = ok(await declineReferral(app, rina, id, '  Agree: income does not support the loan ', 'CAPACITY_TO_REPAY'));
    expect(c.status).toBe('DECLINED');
    expect(c.referral.decision).toEqual(
      expect.objectContaining({
        outcome: 'DECLINED',
        reason: 'Agree: income does not support the loan',
        reasonCode: 'CAPACITY_TO_REPAY',
        reasonLabel: 'Income does not support the repayments',
        amountCentavos: null, grade: null, decidedBy: expect.objectContaining({ displayName: 'Rina Aquino' }) }),
    );
    expect(c.history[c.history.length - 1]).toEqual(expect.objectContaining({ action: 'REFERRAL_DECLINED', fromStatus: 'PENDING_APPROVAL', toStatus: 'DECLINED' }));
    expect(c.offer).toBeNull();
  });

  it('V4: Jose may decline a case above his authority', async () => {
    const id = await pendingApproval(app, paolo, referredMaria400(app, paolo));
    expect(ok(await declineReferral(app, jose, id, 'Too large for this applicant')).status).toBe('DECLINED');
  });

  it('V3: a decline needs a reason', async () => {
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo));
    const before = await state(id);
    for (const reason of [undefined, '    ', 'x'.repeat(501)]) expect(errorFields(await declineReferral(app, rina, id, reason))).toEqual(['reason']);
    expect(await state(id)).toEqual(before);
  });

  it('V3: a decline needs a known reason code', async () => {
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo));
    const before = await state(id);
    expect(errorFields(await post(app, rina, `/cases/${id}/referral/decline`, { reason: 'Income does not support the loan' }))).toEqual(['reasonCode']);
    expect(errorFields(await declineReferral(app, rina, id, 'Income does not support the loan', 'NOT_A_CODE'))).toEqual(['reasonCode']);
    expect(await state(id)).toEqual(before);
  });

  it('V3: the decline reason limit counts the trimmed text', async () => {
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo));
    const text = 'd'.repeat(500);
    const c = ok(await declineReferral(app, rina, id, `  ${text}   `));
    expect(c.status).toBe('DECLINED');
    expect(c.referral.decision.reason).toBe(text);
  });

  it('B7: approving or declining outside Pending approval is a conflict', async () => {
    const approved = await pendingApproval(app, paolo, referredJoel(app, paolo));
    ok(await approveReferral(app, rina, approved));
    const declined = await pendingApproval(app, paolo, referredJoel(app, paolo));
    ok(await declineReferral(app, rina, declined, 'No'));
    for (const id of [approved, declined]) {
      const before = await state(id);
      expectProblem(await approveReferral(app, rina, id), 409);
      expectProblem(await declineReferral(app, rina, id, 'Again'), 409);
      expect(await state(id)).toEqual(before);
    }
  });

  it('B7: two approvers acting at once apply once', async () => {
    for (let round = 0; round < 5; round++) {
      const id = await pendingApproval(app, paolo, referredJoel(app, paolo), { ...JOEL_COUNTER, amountCentavos: 15_000_000 });
      const results = await Promise.all([approveReferral(app, rina, id), declineReferral(app, jose, id, 'Racing')]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await countRows(db, 'referral_decision', id)).toBe(1);
      const actions = await historyActions(db, id);
      expect(actions).toHaveLength(4);
      expect(actions[3]).toBe((await caseStatus(db, id)) === 'APPROVED' ? 'REFERRAL_APPROVED' : 'REFERRAL_DECLINED');
    }
  });

  it('B7: an approver acting on a case another approver decided gets a conflict', async () => {
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo));
    ok(await approveReferral(app, rina, id));
    expectProblem(await readCase(app, jose, id), 404);
    const before = await state(id);
    for (const res of [await approveReferral(app, jose, id), await declineReferral(app, jose, id, 'Late')]) {
      expectProblem(res, 409);
      expect(res.body.detail).toBe('This case is no longer awaiting approval.');
      expect(res.body.detail).not.toMatch(/APPROVED|DECLINED/);
    }
    expect(await state(id)).toEqual(before);
    // A referred case nobody has recommended on was never before approvers: 404.
    const unrecommended = await referredJoel(app, paolo);
    const res = await approveReferral(app, jose, unrecommended);
    expectProblem(res, 404);
    expect(res.body.detail).toBe('Case not found.');
  });

  it('B6: review records cannot be changed or removed', async () => {
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo), JOEL_COUNTER);
    ok(await approveReferral(app, rina, id));
    for (const [table, update] of [
      ['recommendation', 'amount_centavos = 1'],
      ['referral_decision', "outcome = 'DECLINED'"],
    ]) {
      await expect(db.query(`UPDATE ${table} SET ${update} WHERE case_id = $1`, [id])).rejects.toThrow(`${table} is append-only`);
      await expect(db.query(`DELETE FROM ${table} WHERE case_id = $1`, [id])).rejects.toThrow(`${table} is append-only`);
      await expect(db.query(`TRUNCATE ${table} CASCADE`)).rejects.toThrow(/\w+ is append-only/);
    }
    const [rec] = (await db.query('SELECT amount_centavos FROM recommendation WHERE case_id = $1', [id])) as { amount_centavos: string }[];
    const [dec] = (await db.query('SELECT outcome FROM referral_decision WHERE case_id = $1', [id])) as { outcome: string }[];
    expect([rec.amount_centavos, dec.outcome]).toEqual(['12000000', 'APPROVED']);
  });

  it('P4: approver actions refuse non-JSON and extra fields', async () => {
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo));
    const before = await state(id);
    const form = await request(app.getHttpServer()).post(`/cases/${id}/referral/approval`).set('Cookie', rina).type('form').send('x=1');
    expectProblem(form, 415);
    expect(errorFields(await post(app, rina, `/cases/${id}/referral/approval`, { amountCentavos: 100 }))).toEqual(['amountCentavos']);
    expect(errorFields(await post(app, rina, `/cases/${id}/referral/decline`, { reasonCode: 'OTHER', reason: 'No', decidedBy: 'jose.santos' }))).toEqual(['decidedBy']);
    expect(await state(id)).toEqual(before);
  });

  it('P4: an array body is refused before validation', async () => {
    const [ella, marcoCookie] = await Promise.all(['ella.reyes', 'marco.bautista'].map((u) => cookieFor(app, u)));
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo));
    const before = await state(id);
    const booking = await signedCase(app, paolo, { maker: marcoCookie });
    const bookingBefore = await caseStatus(db, booking);
    const [{ n: casesBefore }] = (await db.query('SELECT count(*)::int AS n FROM loan_case')) as { n: number }[];
    const refusals = [
      await post(app, rina, `/cases/${id}/referral/approval`, []),
      await post(app, ella, `/cases/${booking}/booking/approval`, []),
      await post(app, ella, `/cases/${booking}/booking/approval`, [{ x: 1 }]),
      await request(app.getHttpServer()).post('/cases').set('Cookie', paolo).set('Idempotency-Key', 'array-body-0001').send([]),
    ];
    for (const res of refusals) {
      expectProblem(res, 400);
      expect(res.body.detail).toBe('The request body must be a JSON object.');
    }
    expect(await state(id)).toEqual(before);
    expect(await caseStatus(db, booking)).toBe(bookingBefore);
    const [{ n: casesAfter }] = (await db.query('SELECT count(*)::int AS n FROM loan_case')) as { n: number }[];
    expect(casesAfter).toBe(casesBefore);
  });

  it('P4: an empty object is still accepted where no input is taken', async () => {
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo));
    expect(ok(await post(app, rina, `/cases/${id}/referral/approval`, {})).status).toBe('APPROVED');
  });

  it('R6: an authority refusal is traceable', async () => {
    // A counter-offer above Jose's authority, with a rationale that must never reach the log.
    const marker = 'RATIONALE-MARKER-7f3a';
    const id = await pendingApproval(app, paolo, referredMaria400(app, paolo), {
      kind: 'COUNTER_OFFER',
      amountCentavos: 30_000_000,
      tenorMonths: 24,
      overrideReasonCode: 'OTHER',
      rationale: marker,
    });
    const res = await approveReferral(app, jose, id);
    expectProblem(res, 403);
    const forRequest = warnings().filter((l) => l.includes(res.body.requestId));
    // The global problem filter also logs every 403 (access-control); exactly one line names the case.
    const lines = forRequest.filter((l) => l.includes(id));
    expect(lines).toHaveLength(1);
    const joseId = (await staffUser(db, 'jose.santos')).id;
    expect(lines[0]).toContain('/cases/:id/referral/approval');
    expect(lines[0]).toContain(joseId);
    for (const line of forRequest) for (const secret of ['Maria', 'Santos', '30000000', '300000', '300,000', marker]) expect(line).not.toContain(secret);
    // Nor any other warn line written during the test.
    for (const line of warnings()) expect(line).not.toContain(marker);
  });
});

describe('flow F2 end to end', () => {
  withTimeout('200');
  let app: INestApplication;
  beforeAll(async () => {
    await resetTestDatabase();
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it("B2: Joel's counter-offer from application to disbursement (flow F2)", async () => {
    const [paolo, rina, marco, ella] = await Promise.all(['paolo.tan', 'rina.aquino', 'marco.bautista', 'ella.reyes'].map((u) => cookieFor(app, u)));
    const submitted = await submitCase(app, paolo, 'Joel Reyes', 200_000, 36, 45_000);
    expect(submitted.status).toBe('REFERRED');
    expect(submitted.decision).toEqual(expect.objectContaining({ score: 612, grade: 'C' }));
    const id = submitted.id;
    expect(ok(await recommend(app, paolo, id, JOEL_COUNTER)).status).toBe('PENDING_APPROVAL');
    expect(ok(await approveReferral(app, rina, id)).status).toBe('APPROVED');
    expect(ok(await post(app, paolo, `/cases/${id}/offer/acceptance`)).status).toBe('SIGNED');
    expect(ok(await post(app, marco, `/cases/${id}/booking`, { checklist: { decisionComplete: true, offerAccepted: true, documentsSigned: true } })).status).toBe(
      'PENDING_BOOKING_CHECK',
    );
    const c = ok(await post(app, ella, `/cases/${id}/booking/approval`));

    expect(c.status).toBe('DISBURSED');
    for (const part of [c.offer, c.loanAccount]) expect(part.monthlyRateBp).toBe(160);
    expect([c.offer.amountCentavos, c.loanAccount.principalCentavos, c.disbursement.amountCentavos]).toEqual([12_000_000, 12_000_000, 12_000_000]);
    expect([c.offer.tenorMonths, c.loanAccount.tenorMonths]).toEqual([36, 36]);
    expect([c.loanAccount.interestCentavos, c.loanAccount.totalCentavos]).toEqual([6_912_000, 18_912_000]);
    expect(c.loanAccount.schedule.slice(0, 35).every((r: { totalCentavos: number }) => r.totalCentavos === 525_333)).toBe(true);
    expect(c.loanAccount.schedule[35].totalCentavos).toBe(525_345);
    expect(c.history.map((h: { action: string }) => h.action)).toEqual([
      'APPLICATION_SUBMITTED',
      'DECISION_REFERRED',
      'RECOMMENDED_COUNTER_OFFER',
      'REFERRAL_APPROVED',
      'OFFER_ACCEPTED_AND_SIGNED',
      'BOOKING_PREPARED',
      'LOAN_BOOKED',
      'LOAN_DISBURSED',
    ]);
    expect(c.amountCentavos).toBe(20_000_000);
  });
});
