import { type INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import { type DataSource, EntityManager } from 'typeorm';
import { CaseDecisionService } from '../src/cases/case-decision.service';
import { CaseHistoryEntry } from '../src/cases/case-history-entry.entity';
import { SEED_APPLICANTS } from '../src/database/seed/applicants';
import { DecisionRecord } from '../src/decision/decision-record.entity';
import { replay } from '../src/decision/replay';
import { caseHistory, caseStatus, insertCaseInStatus, staffUser } from './cases';
import { openTestDataSource, resetTestDatabase } from './db';
import { cookieFor, createTestApp, expectProblem } from './helpers';

const ID = (name: string) => SEED_APPLICANTS.find((a) => a.fullName === name)!.id;
let keySeq = 0;

type Body = { applicantId: string; amountCentavos: number; tenorMonths: number; declaredMonthlyIncomeCentavos: number };
const app_ = (name: string, pesos: number, tenorMonths: number, incomePesos: number): Body => ({
  applicantId: ID(name),
  amountCentavos: pesos * 100,
  tenorMonths,
  declaredMonthlyIncomeCentavos: incomePesos * 100,
});
const MARIA_150 = () => app_('Maria Santos', 150_000, 24, 85_000);

function submit(app: INestApplication, cookie: string, body: Body) {
  return request(app.getHttpServer()).post('/cases').set('Cookie', cookie).set('Idempotency-Key', `dec-${Date.now()}-${++keySeq}`).send(body);
}

async function setFault(app: INestApplication, cookie: string, name: string, fault: string): Promise<void> {
  await request(app.getHttpServer()).put(`/simulators/${name}`).set('Cookie', cookie).send({ fault }).expect(200);
}

async function records(db: DataSource, caseId: string): Promise<DecisionRecord[]> {
  return db.getRepository(DecisionRecord).find({ where: { caseId }, order: { decidedAt: 'ASC' } });
}

/** Runs `fn` with SIMULATOR_TIMEOUT_MS set for apps created inside it. */
function withTimeout(ms: string | undefined): void {
  let saved: string | undefined;
  beforeAll(() => {
    saved = process.env.SIMULATOR_TIMEOUT_MS;
    if (ms === undefined) delete process.env.SIMULATOR_TIMEOUT_MS;
    else process.env.SIMULATOR_TIMEOUT_MS = ms;
  });
  afterAll(() => {
    if (saved === undefined) delete process.env.SIMULATOR_TIMEOUT_MS;
    else process.env.SIMULATOR_TIMEOUT_MS = saved;
  });
}

/** credit-decision spec: decision records, deciding on submit, Run decision. */

let db: DataSource;

beforeAll(async () => {
  await resetTestDatabase();
  db = await openTestDataSource();
});

afterAll(async () => {
  await db.destroy();
});

describe('decision records', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('D8: a decision record cannot be changed or deleted', async () => {
    const paolo = await staffUser(db, 'paolo.tan');
    const caseId = await insertCaseInStatus(db, 'REFERRED', paolo.id);
    const [{ id }] = (await db.query(
      `INSERT INTO decision_record (case_id, ruleset_version, scorecard_version, inputs, rule_results, outcome, reason_codes, request_id)
       VALUES ($1, 'ruleset-v1', 'scorecard-v1', '{}', '[]', 'REFERRED', ARRAY['BUREAU_UNAVAILABLE'], 'req-append-only') RETURNING id`,
      [caseId],
    )) as { id: string }[];
    const before = (await db.query('SELECT * FROM decision_record WHERE id = $1', [id])) as unknown[];

    await expect(db.query(`UPDATE decision_record SET outcome = 'AUTO_APPROVED' WHERE id = $1`, [id])).rejects.toThrow('decision_record is append-only');
    await expect(db.query('DELETE FROM decision_record WHERE id = $1', [id])).rejects.toThrow('decision_record is append-only');
    expect(await db.query('SELECT * FROM decision_record WHERE id = $1', [id])).toEqual(before);
  });
});

describe('deciding on submit', () => {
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
  afterEach(async () => {
    for (const name of ['bureau', 'kyc-aml', 'core']) await setFault(app, admin, name, 'none');
  });

  const decided = async (body: Body) => {
    const res = await submit(app, paolo, body);
    expect(res.status).toBe(201);
    return res.body as { id: string; status: string; history: { action: string; fromStatus: string | null; toStatus: string; actor: { id: string }; requestId: string }[]; decision: { outcome: string; score: number | null; grade: string | null; reasons: { code: string; label: string }[] } };
  };
  const codes = (c: Awaited<ReturnType<typeof decided>>) => c.decision.reasons.map((r) => r.code);

  it('D1: a sanctions hit auto-declines without a score', async () => {
    const c = await decided(app_('Ramon Cruz', 50_000, 12, 60_000));
    expect(c.status).toBe('AUTO_DECLINED');
    expect(codes(c)).toEqual(['SANCTIONS_MATCH']);
    expect(c.decision).toMatchObject({ score: null, grade: null });
  });

  it('D2: age outside 21 to 65 is a knockout', async () => {
    const c = await decided(app_('Lito Garcia', 80_000, 24, 40_000));
    expect(c.status).toBe('AUTO_DECLINED');
    expect(codes(c)).toEqual(['AGE_OUT_OF_RANGE']);
    expect(c.decision.score).toBeNull();
  });

  it('D2: applicants under 21 are knocked out before any score', async () => {
    for (const [name, amount, income] of [
      ['Kyla Mendoza', 30_000, 25_000],
      ['Paul Villanueva', 50_000, 30_000],
    ] as const) {
      const c = await decided(app_(name, amount, 12, income));
      expect([name, c.status, codes(c)]).toEqual([name, 'AUTO_DECLINED', ['AGE_OUT_OF_RANGE']]);
      expect(c.decision).toMatchObject({ score: null, grade: null });
    }
  });

  it('D3: an applicant aged exactly 21 is scored and approved', async () => {
    const c = await decided(app_('Ana Dizon', 60_000, 12, 40_000));
    expect(c.status).toBe('APPROVED');
    expect(c.decision).toMatchObject({ outcome: 'AUTO_APPROVED', score: 713, grade: 'B' });
    expect(codes(c)).toEqual([]);
    const rules = (c.decision as unknown as { ruleResults: { rule: string; result: string }[] }).ruleResults;
    expect(rules.find((r) => r.rule === 'AGE')?.result).toBe('pass');
  });

  it('D9: DTI above 60 percent is a knockout', async () => {
    const c = await decided(app_('Nico Ramos', 100_000, 24, 35_000));
    expect(c.status).toBe('AUTO_DECLINED');
    expect(codes(c)).toEqual(['DTI_ABOVE_CAP']);
    expect(c.decision.score).toBeNull();
  });

  it('D3: good score, no trigger, amount within the limit auto-approves', async () => {
    const c = await decided(MARIA_150());
    expect(c.status).toBe('APPROVED');
    expect(c.decision).toMatchObject({ outcome: 'AUTO_APPROVED', score: 746, grade: 'A', reasons: [] });
  });

  it('D4: grey-zone score with a thin file refers', async () => {
    const c = await decided(app_('Joel Reyes', 200_000, 36, 45_000));
    expect(c.status).toBe('REFERRED');
    expect(codes(c)).toEqual(['SCORE_GREY_ZONE', 'THIN_FILE']);
    expect(c.decision).toMatchObject({ score: 612, grade: 'C' });
  });

  it('D5: a score below 600 auto-declines with its negative factors', async () => {
    const c = await decided(app_('Bea Flores', 50_000, 12, 30_000));
    expect(c.status).toBe('AUTO_DECLINED');
    expect(codes(c)).toEqual(['SCORE_BELOW_THRESHOLD', 'HIGH_DTI', 'RECENT_MISSED_PAYMENT']);
    expect(c.decision).toMatchObject({ score: 530, grade: 'E' });
  });

  it('D6: a good score above the auto-approval limit refers', async () => {
    const c = await decided(app_('Maria Santos', 400_000, 24, 85_000));
    expect(c.status).toBe('REFERRED');
    expect(codes(c)).toEqual(['AMOUNT_ABOVE_AUTO_LIMIT']);
    expect(c.decision).toMatchObject({ score: 726, grade: 'B' });
  });

  it('D9: DTI above 40 percent refers', async () => {
    const c = await decided(app_('Maria Santos', 300_000, 12, 85_000));
    expect(c.status).toBe('REFERRED');
    expect(codes(c)).toEqual(['DTI_ABOVE_40']);
    expect(c.decision).toMatchObject({ score: 701, grade: 'B' });
  });

  it('X1: bureau outage or timeout refers, not declines', async () => {
    for (const fault of ['outage', 'timeout', 'malformed']) {
      await setFault(app, admin, 'bureau', fault);
      const started = Date.now();
      const c = await decided(MARIA_150());
      expect(Date.now() - started).toBeLessThan(5000);
      expect(c.status).toBe('REFERRED');
      expect(codes(c)).toEqual(['BUREAU_UNAVAILABLE']);
      expect(c.decision.score).toBeNull();
    }
  });

  it("D8: Joel's referral shows the bureau, screening and core data", async () => {
    const created = await decided(app_('Joel Reyes', 200_000, 36, 45_000));
    expect(created.status).toBe('REFERRED');
    const read = await request(app.getHttpServer()).get(`/cases/${created.id}`).set('Cookie', paolo).expect(200);
    expect(read.body.decision.providerData).toEqual({
      bureau: { fileDepth: 'THIN', monthlyObligationsCentavos: 350_000, existingDefault: false, recentMissedPayment: false },
      kycAml: { sanctionsMatch: false },
      core: { yearsAsCustomer: 2, stableSalaryInflow: false },
    });
    expect(read.body.decision.simulated).toBe(true);
  });

  it('X1: an unavailable provider shows no data', async () => {
    await setFault(app, admin, 'bureau', 'outage');
    const created = await decided(MARIA_150());
    expect(created.status).toBe('REFERRED');
    const read = await request(app.getHttpServer()).get(`/cases/${created.id}`).set('Cookie', paolo).expect(200);
    expect(read.body.decision.providers.bureau).toBe('unavailable');
    expect(read.body.decision.providerData).toEqual({
      bureau: null,
      kycAml: { sanctionsMatch: false },
      core: { yearsAsCustomer: 6, stableSalaryInflow: true },
    });
  });

  it('X1: AML or core outage refers with its own reason', async () => {
    await setFault(app, admin, 'kyc-aml', 'outage');
    const aml = await decided(MARIA_150());
    expect([aml.status, codes(aml)]).toEqual(['REFERRED', ['AML_UNAVAILABLE']]);
    await setFault(app, admin, 'kyc-aml', 'none');
    await setFault(app, admin, 'core', 'outage');
    const core = await decided(MARIA_150());
    expect([core.status, codes(core)]).toEqual(['REFERRED', ['CORE_UNAVAILABLE']]);
  });

  it('X1: a knockout that can still be checked declines despite an outage', async () => {
    await setFault(app, admin, 'bureau', 'outage');
    const lito = await decided(app_('Lito Garcia', 80_000, 24, 40_000));
    expect([lito.status, codes(lito)]).toEqual(['AUTO_DECLINED', ['AGE_OUT_OF_RANGE']]);
    const ramon = await decided(app_('Ramon Cruz', 50_000, 12, 60_000));
    expect([ramon.status, codes(ramon)]).toEqual(['AUTO_DECLINED', ['SANCTIONS_MATCH']]);
  });

  it('X1: a sanctions check that cannot run refers', async () => {
    await setFault(app, admin, 'kyc-aml', 'timeout');
    const ramon = await decided(app_('Ramon Cruz', 50_000, 12, 60_000));
    expect([ramon.status, codes(ramon)]).toEqual(['REFERRED', ['AML_UNAVAILABLE']]);
  });

  it('D7: reason codes come with labels', async () => {
    for (const body of [app_('Joel Reyes', 200_000, 36, 45_000), app_('Bea Flores', 50_000, 12, 30_000)]) {
      const c = await decided(body);
      const read = await request(app.getHttpServer()).get(`/cases/${c.id}`).set('Cookie', paolo).expect(200);
      expect(read.body.decision.reasons.length).toBeGreaterThan(0);
      for (const r of read.body.decision.reasons as { code: string; label: string }[]) {
        expect(r.label.trim().length).toBeGreaterThan(0);
        expect(r.label).not.toBe(r.code);
      }
    }
  });

  it('U3: simulated responses are marked and match the seed', async () => {
    const c = await decided(app_('Joel Reyes', 200_000, 36, 45_000));
    const [rec] = await records(db, c.id);
    expect(rec.inputs.bureau).toEqual({ status: 'answered', response: { simulated: true, fileDepth: 'THIN', monthlyObligationsCentavos: 350_000, existingDefault: false, recentMissedPayment: false } });
    expect(rec.inputs.kycAml).toEqual({ status: 'answered', response: { simulated: true, sanctionsMatch: false } });
    expect(rec.inputs.core).toEqual({ status: 'answered', response: { simulated: true, yearsAsCustomer: 2, stableSalaryInflow: false } });
  });

  it('D8: the decision record holds inputs, versions and outcome', async () => {
    const c = await decided(app_('Joel Reyes', 200_000, 36, 45_000));
    const recs = await records(db, c.id);
    expect(recs).toHaveLength(1);
    const [rec] = recs;
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
    expect(rec).toMatchObject({
      rulesetVersion: 'ruleset-v1',
      scorecardVersion: 'scorecard-v1',
      score: 612,
      grade: 'C',
      outcome: 'REFERRED',
      reasonCodes: ['SCORE_GREY_ZONE', 'THIN_FILE'],
    });
    expect(rec.inputs.application).toEqual({ amountCentavos: 20_000_000, tenorMonths: 36, declaredMonthlyIncomeCentavos: 4_500_000, birthDate: '1999-08-02', asOfDate: today });
    expect(rec.ruleResults).toEqual([
      { rule: 'AGE', result: 'pass' },
      { rule: 'SANCTIONS', result: 'pass' },
      { rule: 'EXISTING_DEFAULT', result: 'pass' },
      { rule: 'DTI_CAP', result: 'pass' },
    ]);
    expect(rec.dtiNumerator).not.toBeNull();
    expect(rec.requestId).toBe(c.history[0].requestId);
  });

  it('B6: the decision moves the case and is recorded in its history', async () => {
    const paoloUser = await staffUser(db, 'paolo.tan');
    const c = await decided(MARIA_150());
    expect(c.history).toHaveLength(2);
    expect(c.history[1]).toMatchObject({ action: 'DECISION_AUTO_APPROVED', fromStatus: 'SUBMITTED', toStatus: 'APPROVED', actor: { id: paoloUser.id } });
    expect(c.history[1].requestId).toBe(c.history[0].requestId);
  });

  it('B6: a decision whose record cannot be stored changes nothing', async () => {
    const paoloUser = await staffUser(db, 'paolo.tan');
    const caseId = await insertCaseInStatus(db, 'SUBMITTED', paoloUser.id);
    const original = EntityManager.prototype.insert;
    const spy = jest.spyOn(EntityManager.prototype, 'insert').mockImplementation(function (this: EntityManager, target: unknown, ...rest: unknown[]) {
      if (target === DecisionRecord) return Promise.reject(new Error('decision record could not be stored'));
      return (original as (...a: unknown[]) => ReturnType<EntityManager['insert']>).call(this, target, ...rest);
    } as EntityManager['insert']);
    try {
      await expect(app.get(CaseDecisionService).decide(caseId, paoloUser, 'req-record-fails')).rejects.toThrow('decision record could not be stored');
    } finally {
      spy.mockRestore();
    }
    expect(await caseStatus(db, caseId)).toBe('SUBMITTED');
    expect(await caseHistory(db, caseId)).toHaveLength(0);
    expect(await records(db, caseId)).toHaveLength(0);
  });

  it('B6: a decision whose history entry cannot be written leaves no decision record', async () => {
    const paoloUser = await staffUser(db, 'paolo.tan');
    const caseId = await insertCaseInStatus(db, 'SUBMITTED', paoloUser.id);
    const original = EntityManager.prototype.insert;
    // The decision record is written first; the history entry after it fails.
    const spy = jest.spyOn(EntityManager.prototype, 'insert').mockImplementation(function (this: EntityManager, target: unknown, ...rest: unknown[]) {
      if (target === CaseHistoryEntry) return Promise.reject(new Error('history entry could not be stored'));
      return (original as (...a: unknown[]) => ReturnType<EntityManager['insert']>).call(this, target, ...rest);
    } as EntityManager['insert']);
    try {
      await expect(app.get(CaseDecisionService).decide(caseId, paoloUser, 'req-history-fails')).rejects.toThrow('history entry could not be stored');
    } finally {
      spy.mockRestore();
    }
    expect(await caseStatus(db, caseId)).toBe('SUBMITTED');
    expect(await records(db, caseId)).toHaveLength(0);
    expect(await caseHistory(db, caseId)).toHaveLength(0);
  });

  it('D8: replay gives the identical result', async () => {
    await setFault(app, admin, 'bureau', 'outage');
    const outage = await decided(MARIA_150());
    await setFault(app, admin, 'bureau', 'none');
    const ids = [outage.id];
    for (const body of [
      MARIA_150(),
      app_('Joel Reyes', 200_000, 36, 45_000),
      app_('Bea Flores', 50_000, 12, 30_000),
      app_('Ramon Cruz', 50_000, 12, 60_000),
      app_('Lito Garcia', 80_000, 24, 40_000),
      app_('Nico Ramos', 100_000, 24, 35_000),
    ]) {
      ids.push((await decided(body)).id);
    }
    for (const id of ids) {
      const [rec] = await records(db, id);
      const again = replay(rec);
      expect({
        outcome: again.outcome,
        score: again.score,
        grade: again.grade,
        ruleResults: again.ruleResults,
        reasonCodes: again.reasonCodes,
        dtiNumerator: again.dti?.numerator ?? null,
        dtiDenominator: again.dti?.denominator ?? null,
      }).toEqual({
        outcome: rec.outcome,
        score: rec.score,
        grade: rec.grade,
        ruleResults: rec.ruleResults,
        reasonCodes: rec.reasonCodes,
        dtiNumerator: rec.dtiNumerator,
        dtiDenominator: rec.dtiDenominator,
      });
    }
  });
});

describe('a stuck provider with the default timeout', () => {
  withTimeout(undefined);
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

  it('X1: a stuck provider cannot hang a request', async () => {
    await setFault(app, admin, 'core', 'timeout');
    const started = Date.now();
    const res = await submit(app, paolo, MARIA_150());
    const elapsed = Date.now() - started;
    await setFault(app, admin, 'core', 'none');
    expect(res.status).toBe(201);
    expect(elapsed).toBeGreaterThanOrEqual(2900);
    expect(elapsed).toBeLessThan(5000);
    expect(res.body.status).toBe('REFERRED');
    expect(res.body.decision.reasons.map((r: { code: string }) => r.code)).toEqual(['CORE_UNAVAILABLE']);
  }, 15_000);
});

describe('run decision', () => {
  withTimeout('200');
  let app: INestApplication;
  let paolo: string;
  let paoloUser: { id: string; role: 'LOAN_OFFICER' | 'APPROVER' | 'LOAN_OPERATIONS' };
  beforeAll(async () => {
    app = await createTestApp();
    paolo = await cookieFor(app, 'paolo.tan');
    paoloUser = await staffUser(db, 'paolo.tan');
  });
  afterAll(async () => {
    await app.close();
  });

  const run = (cookie: string, id: string) => request(app.getHttpServer()).post(`/cases/${id}/decision`).set('Cookie', cookie);

  it('A1: an unexpected decision error leaves the case Submitted', async () => {
    const service = app.get(CaseDecisionService);
    const spy = jest.spyOn(service, 'decide').mockRejectedValueOnce(new Error('unexpected failure'));
    const errors = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    let res: request.Response;
    try {
      res = await submit(app, paolo, MARIA_150());
    } finally {
      spy.mockRestore();
    }
    const lines = errors.mock.calls.map((c) => c.map(String).join(' '));
    errors.mockRestore();
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('SUBMITTED');
    expect(res.body.history).toHaveLength(1);
    expect(res.body.decision).toBeNull();
    const line = lines.find((l) => l.includes(res.body.history[0].requestId));
    expect(line).toBeDefined();
    for (const personal of ['Maria Santos', '1992-05-14', '8500000', '15000000']) expect(line).not.toContain(personal);
    // The error's message is not logged either: a future error could echo values into it (non-negotiable 13).
    expect(lines.join('\n')).not.toContain('unexpected failure');

    const after = await run(paolo, res.body.id);
    expect(after.status).toBe(200);
    expect(after.body.status).toBe('APPROVED');
  });

  it('D8: run decision decides a case left in Submitted', async () => {
    const caseId = await insertCaseInStatus(db, 'SUBMITTED', paoloUser.id);
    const res = await run(paolo, caseId);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('APPROVED');
    expect(await records(db, caseId)).toHaveLength(1);
    expect((await caseHistory(db, caseId)).map((h) => h.action)).toEqual(['DECISION_AUTO_APPROVED']);
  });

  it('B7: running the decision on a decided case is a conflict', async () => {
    const created = await submit(app, paolo, MARIA_150()).expect(201);
    const before = { history: await caseHistory(db, created.body.id), records: (await records(db, created.body.id)).length };
    const res = await run(paolo, created.body.id);
    expectProblem(res, 409);
    expect(res.body.title).toBe('Conflict');
    expect(await caseStatus(db, created.body.id)).toBe('APPROVED');
    expect(await caseHistory(db, created.body.id)).toEqual(before.history);
    expect(await records(db, created.body.id)).toHaveLength(before.records);
  });

  it('R4: only the creating officer can run the decision', async () => {
    const caseId = await insertCaseInStatus(db, 'SUBMITTED', paoloUser.id);
    const andrea = await run(await cookieFor(app, 'andrea.lim'), caseId);
    expectProblem(andrea, 404);
    expect(andrea.body.detail).toBe('Case not found.');
    expectProblem(await run(await cookieFor(app, 'rina.aquino'), caseId), 403);
    expect(await caseStatus(db, caseId)).toBe('SUBMITTED');
  });

  it('B7: concurrent runs of the decision give one decision', async () => {
    const caseId = await insertCaseInStatus(db, 'SUBMITTED', paoloUser.id);
    const results = await Promise.all([run(paolo, caseId), run(paolo, caseId)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await records(db, caseId)).toHaveLength(1);
    expect((await caseHistory(db, caseId)).filter((h) => h.action.startsWith('DECISION_'))).toHaveLength(1);
  });

  it('P4: malformed case ID is refused', async () => {
    for (const id of ['not-a-uuid', '%00']) {
      const res = await run(paolo, id);
      expectProblem(res, 400);
      expect(res.body.errors).toEqual([{ field: 'id', messages: ['The case ID must be a UUID.'] }]);
    }
  });
});
