import { type INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { SEED_APPLICANTS } from '../src/database/seed/applicants';
import { CasesService } from '../src/cases/cases.service';
import { accept, approve, declineOffer, post, prepare, reject, retryBooking, retryDisbursement, signedCase, submitMaria } from './booking';
import { caseCounts, caseStatus, insertCaseInStatus, MARIA_ID, staffUser } from './cases';
import { openTestDataSource, resetTestDatabase } from './db';
import { cookieFor, createTestApp, expectProblem } from './helpers';
import { AS_REQUESTED, approveReferral, declineReferral, JOEL_COUNTER, pendingApproval, recommend, referredJoel } from './referrals';

/** GET /cases and GET /cases/:id (loan-applications, case-lifecycle and access-control specs). */

const VALID = { applicantId: MARIA_ID, amountCentavos: 15_000_000, tenorMonths: 24, declaredMonthlyIncomeCentavos: 8_500_000 };
let keySeq = 0;

let db: DataSource;
let app: INestApplication;
let paolo: string;
let andrea: string;
let rina: string;
let marco: string;
let admin: string;

beforeAll(async () => {
  await resetTestDatabase();
  db = await openTestDataSource();
  app = await createTestApp();
  [paolo, andrea, rina, marco, admin] = await Promise.all(
    ['paolo.tan', 'andrea.lim', 'rina.aquino', 'marco.bautista', 'test.admin'].map((u) => cookieFor(app, u)),
  );
}, 15_000); // database reset plus parallel bcrypt sign-ins can pass Jest's 5 s hook default on a slow CI runner

afterAll(async () => {
  await app.close();
  await db.destroy();
});

async function createCase(cookie: string, body: object = VALID): Promise<{ id: string; reference: string } & Record<string, unknown>> {
  const res = await request(app.getHttpServer())
    .post('/cases')
    .set('Cookie', cookie)
    .set('Idempotency-Key', `read-${Date.now()}-${++keySeq}`)
    .send(body);
  if (res.status !== 201) throw new Error(`create failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

const getCase = (cookie: string, id: string) => request(app.getHttpServer()).get(`/cases/${id}`).set('Cookie', cookie);

/** Captures what the app writes at warn and error level during one test. */
function captureLogs(): { warnings: () => string[]; errors: () => string[] } {
  let warn: jest.SpyInstance;
  let error: jest.SpyInstance;
  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    warn.mockRestore();
    error.mockRestore();
  });
  const lines = (spy: jest.SpyInstance) => spy.mock.calls.map((args: unknown[]) => args.map(String).join(' '));
  return { warnings: () => lines(warn), errors: () => lines(error) };
}

describe('listing applications', () => {
  it('A3: officer sees only their own cases, newest first', async () => {
    const first = await createCase(paolo);
    const second = await createCase(paolo, { ...VALID, amountCentavos: 20_000_000 });
    const andreaCase = await createCase(andrea);

    const res = await request(app.getHttpServer()).get('/cases').set('Cookie', paolo);
    expect(res.status).toBe(200);
    const ids = (res.body.items as { id: string }[]).map((i) => i.id);
    expect(ids).not.toContain(andreaCase.id);
    // Only Paolo's cases from this test and earlier ones in this file; the two newest are second, first.
    expect(ids.slice(0, 2)).toEqual([second.id, first.id]);
    expect(res.body.count).toBe(ids.length);
    const paoloUser = await staffUser(db, 'paolo.tan');
    const [{ n }] = (await db.query('SELECT count(*)::int AS n FROM loan_case WHERE created_by = $1', [paoloUser.id])) as { n: number }[];
    expect(res.body.count).toBe(n);
    expect(res.body.items[0]).toEqual({
      id: second.id,
      reference: second.reference,
      status: 'APPROVED',
      applicantName: 'Maria Santos',
      amountCentavos: 20_000_000,
      tenorMonths: 24,
      createdAt: expect.any(String),
    });
  });

  it('R4: the testing account lists every case', async () => {
    const mine = await createCase(paolo);
    const theirs = await createCase(andrea, { ...VALID, amountCentavos: 20_000_000 });
    const res = await request(app.getHttpServer()).get('/cases').set('Cookie', admin);
    expect(res.status).toBe(200);
    const [{ n }] = (await db.query('SELECT count(*)::int AS n FROM loan_case')) as { n: number }[];
    expect(res.body.count).toBe(n);
    expect(res.body.items).toHaveLength(n);
    // Both officers' cases, newest first.
    expect((res.body.items as { id: string }[]).slice(0, 2).map((i) => i.id)).toEqual([theirs.id, mine.id]);
  });

  it('R4: other roles cannot list applications', async () => {
    for (const cookie of [rina, marco]) {
      const res = await request(app.getHttpServer()).get('/cases').set('Cookie', cookie);
      expectProblem(res, 403);
    }
  });
});

describe('reading a case', () => {
  const logs = captureLogs();

  it('A3: data and status are unchanged after a refresh', async () => {
    const created = await createCase(paolo);
    const read = await getCase(paolo, created.id);
    expect(read.status).toBe(200);
    expect(read.body).toEqual(created);
    expect(read.body.status).toBe('APPROVED');
    expect(read.body.history.map((h: { toStatus: string }) => h.toStatus)).toEqual(['SUBMITTED', 'APPROVED']);
    expect(read.body.decision).toMatchObject({ outcome: 'AUTO_APPROVED', score: 746, grade: 'A' });

    // A newly started API instance reads the same case from the database.
    const fresh = await createTestApp();
    try {
      const again = await request(fresh.getHttpServer()).get(`/cases/${created.id}`).set('Cookie', await cookieFor(fresh, 'paolo.tan'));
      expect(again.status).toBe(200);
      expect(again.body).toEqual(created);
    } finally {
      await fresh.close();
    }
  });

  it('A3: an approved referral reads the same after a restart', async () => {
    const rinaCookie = await cookieFor(app, 'rina.aquino');
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo), JOEL_COUNTER);
    const approved = await approveReferral(app, rinaCookie, id);
    expect(approved.status).toBe(200);
    expect(approved.body.referral.decision).toMatchObject({ outcome: 'APPROVED', amountCentavos: 12_000_000, tenorMonths: 36, grade: 'C' });

    const fresh = await createTestApp();
    try {
      const again = await request(fresh.getHttpServer()).get(`/cases/${id}`).set('Cookie', await cookieFor(fresh, 'rina.aquino'));
      expect(again.status).toBe(200);
      expect(again.body.referral).toEqual(approved.body.referral);
      expect(again.body.referral.recommendation.overrideReason).toEqual({ code: 'THIN_FILE_REDUCE_EXPOSURE', label: 'Thin file: reduce exposure' });
      expect(again.body.history).toEqual(approved.body.history);
    } finally {
      await fresh.close();
    }
  });

  it('A3: a disbursed case reads the same after a restart', async () => {
    const [marco, ella] = [await cookieFor(app, 'marco.bautista'), await cookieFor(app, 'ella.reyes')];
    const id = await signedCase(app, paolo, { maker: marco });
    const approved = await approve(app, ella, id);
    expect(approved.status).toBe(200);
    expect(approved.body.status).toBe('DISBURSED');

    const fresh = await createTestApp();
    try {
      const again = await request(fresh.getHttpServer()).get(`/cases/${id}`).set('Cookie', await cookieFor(fresh, 'marco.bautista'));
      expect(again.status).toBe(200);
      for (const part of ['offer', 'bookingChecklist', 'booking', 'loanAccount', 'disbursement', 'bookingAttempts', 'history', 'status']) {
        expect(again.body[part]).toEqual(approved.body[part]);
      }
    } finally {
      await fresh.close();
    }
  });

  it('R4: officer opens their own case', async () => {
    const created = await createCase(paolo);
    const res = await getCase(paolo, created.id);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(created.id);
  });

  it('R4: another officer cannot see the case', async () => {
    const created = await createCase(paolo);
    const refused = await getCase(andrea, created.id);
    expectProblem(refused, 404);
    expect(refused.body.detail).toBe('Case not found.');
    const missing = await getCase(andrea, '0f0e0d0c-0b0a-4908-8706-050403020100');
    expectProblem(missing, 404);
    for (const key of ['status', 'title', 'detail', 'type'] as const) expect(refused.body[key]).toEqual(missing.body[key]);
    expect(JSON.stringify(refused.body)).not.toContain('Maria');
  });

  it('R4: approver and operations cannot see a Submitted case', async () => {
    // Placed in SUBMITTED by SQL: a case created through the API is decided at once (A-24).
    const caseId = await insertCaseInStatus(db, 'SUBMITTED', (await staffUser(db, 'paolo.tan')).id);
    for (const cookie of [rina, marco]) {
      const res = await getCase(cookie, caseId);
      expectProblem(res, 404);
      expect(res.body.detail).toBe('Case not found.');
    }
  });

  it('R4: operations see an approved case but not a referred or declined one', async () => {
    const approved = await createCase(paolo);
    const referred = await createCase(paolo, { applicantId: SEED_APPLICANTS[1].id, amountCentavos: 20_000_000, tenorMonths: 36, declaredMonthlyIncomeCentavos: 4_500_000 });
    const declined = await createCase(paolo, { applicantId: SEED_APPLICANTS[2].id, amountCentavos: 5_000_000, tenorMonths: 12, declaredMonthlyIncomeCentavos: 6_000_000 });
    expect([approved.status, referred.status, declined.status]).toEqual(['APPROVED', 'REFERRED', 'AUTO_DECLINED']);
    expect((await getCase(marco, approved.id)).status).toBe(200);
    for (const c of [referred, declined]) {
      const res = await getCase(marco, c.id);
      expectProblem(res, 404);
      expect(res.body.detail).toBe('Case not found.');
    }
    expectProblem(await getCase(rina, approved.id), 404);
  });

  it('R4: a refused case read changes nothing', async () => {
    const created = await createCase(paolo);
    expectProblem(await getCase(andrea, created.id), 404);
    const after = await getCase(paolo, created.id);
    expect(after.body).toEqual(created);
  });

  it('P4: malformed case ID is refused', async () => {
    for (const id of ['not-a-uuid', '%00', 'a'.repeat(37)]) {
      const res = await getCase(paolo, id);
      expectProblem(res, 400);
      expect(res.body.errors).toEqual([{ field: 'id', messages: ['The case ID must be a UUID.'] }]);
    }
    expect(logs.errors()).toEqual([]);
  });

  it('R6: refused case read is traceable', async () => {
    const andreaUser = await staffUser(db, 'andrea.lim');
    const created = await createCase(paolo);
    const refused = await getCase(andrea, created.id);
    expectProblem(refused, 404);

    const lines = logs.warnings().filter((l) => l.includes(refused.body.requestId));
    expect(lines).toHaveLength(1);
    const [line] = lines;
    for (const part of ['GET', '/cases/:id', andreaUser.id, created.id]) expect(line).toContain(part);
    for (const personal of ['Maria Santos', '1992-05-14', '8500000', '15000000']) expect(line).not.toContain(personal);

    const missing = await getCase(andrea, '0f0e0d0c-0b0a-4908-8706-050403020100');
    expectProblem(missing, 404);
    expect(logs.warnings().filter((l) => l.includes(missing.body.requestId))).toEqual([]);
  });

  it('P3: an unexpected error is logged without its message', async () => {
    const created = await createCase(paolo);
    const service = app.get(CasesService);
    const failure = new Error('duplicate key value violates unique constraint\nDETAIL: Key (applicant_id)=(Maria Santos 1992-05-14) already exists.');
    const spy = jest.spyOn(service, 'getVisible').mockRejectedValueOnce(failure);
    let res: request.Response;
    try {
      res = await getCase(paolo, created.id);
    } finally {
      spy.mockRestore();
    }
    expectProblem(res, 500);
    expect(res.body.detail).toBe('An unexpected error occurred. Quote the request ID if you report it.');
    const lines = logs.errors().filter((l) => l.includes(res.body.requestId));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('/cases/:id');
    expect(lines[0]).toContain('Error');
    for (const text of ['duplicate key', 'DETAIL', 'Maria Santos', '1992-05-14']) expect(lines[0]).not.toContain(text);
  });
});

describe('the testing account (add-simulator-admin)', () => {
  it('R4: the testing account reads every case and acts on none', async () => {
    const paoloId = (await staffUser(db, 'paolo.tan')).id;
    const submitted = await insertCaseInStatus(db, 'SUBMITTED', paoloId);
    const referred = await referredJoel(app, paolo);
    const approved = (await submitMaria(app, paolo)).id;
    const signed = await signedCase(app, paolo);
    const pendingCheck = await signedCase(app, paolo, { maker: marco });
    const cases = [submitted, referred, approved, signed, pendingCheck];

    for (const id of cases) {
      const res = await getCase(admin, id);
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(id);
    }

    // Every record a case action could write, by table (design D10).
    const RECORD_TABLES = ['decision_record', 'recommendation', 'referral_decision', 'offer_acceptance', 'booking_preparation', 'booking_check', 'booking_attempt', 'loan_account', 'disbursement'];
    const records = async () => Object.fromEntries(await Promise.all(RECORD_TABLES.map(async (t) => [t, ((await db.query(`SELECT count(*)::int AS n FROM ${t}`)) as { n: number }[])[0].n] as const)));
    const statusesBefore = await Promise.all(cases.map((id) => caseStatus(db, id)));
    const countsBefore = await caseCounts(db);
    const recordsBefore = await records();
    const refused = [
      await request(app.getHttpServer()).get('/applicants').set('Cookie', admin),
      ...(await Promise.all(['referrals', 'approvals', 'bookings'].map((q) => request(app.getHttpServer()).get(`/queues/${q}`).set('Cookie', admin)))),
      await request(app.getHttpServer()).post('/cases').set('Cookie', admin).set('Idempotency-Key', `admin-${Date.now()}`).send(VALID),
      await post(app, admin, `/cases/${submitted}/decision`),
      await recommend(app, admin, referred, AS_REQUESTED),
      await approveReferral(app, admin, referred),
      await declineReferral(app, admin, referred, 'Testing account'),
      await accept(app, admin, approved),
      await declineOffer(app, admin, approved),
      await prepare(app, admin, signed),
      await approve(app, admin, pendingCheck),
      await reject(app, admin, pendingCheck, 'Testing account'),
      await retryBooking(app, admin, pendingCheck),
      await retryDisbursement(app, admin, pendingCheck),
    ];
    for (const res of refused) expectProblem(res, 403);
    expect(await Promise.all(cases.map((id) => caseStatus(db, id)))).toEqual(statusesBefore);
    expect(await caseCounts(db)).toEqual(countsBefore);
    expect(await records()).toEqual(recordsBefore);
  });
});
