import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { SEED_APPLICANTS } from '../src/database/seed/applicants';
import { caseCounts, caseHistory, MARIA_ID, staffUser } from './cases';
import { openTestDataSource, resetTestDatabase } from './db';
import { cookieFor, createTestApp, expectProblem } from './helpers';

/*
 * POST /cases (loan-applications spec). Each describe has its own app, so the
 * 100 requests per user per route limit never carries over. "Nothing saved" is
 * checked by counting loan_case and case_history rows before and after.
 */

const AMOUNT_MESSAGE = 'Amount must be between ₱20,000 and ₱500,000, in whole pesos.';
const TENOR_MESSAGE = 'Tenor must be between 6 and 36 months, in whole months.';
const INCOME_MESSAGE = 'Declared monthly income must be between ₱1 and ₱10,000,000, in whole pesos.';
const KEY_MESSAGE = 'Send an Idempotency-Key header of 8 to 64 letters, digits or hyphens.';

const VALID = {
  applicantId: MARIA_ID,
  amountCentavos: 15_000_000,
  tenorMonths: 24,
  declaredMonthlyIncomeCentavos: 8_500_000,
};

let db: DataSource;
let keySeq = 0;
const newKey = () => `key-${Date.now()}-${++keySeq}`;

beforeAll(async () => {
  await resetTestDatabase();
  db = await openTestDataSource();
});

afterAll(async () => {
  await db.destroy();
});

function useApp(): () => INestApplication {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });
  return () => app;
}

function submit(app: INestApplication, cookie: string, body: unknown, key: string | null = newKey()) {
  const req = request(app.getHttpServer()).post('/cases').set('Cookie', cookie);
  if (key !== null) req.set('Idempotency-Key', key);
  return req.send(body as object);
}

/** Expects a 400 with an `errors` entry for `field` (and, if given, that message), and that nothing was saved. */
async function expectFieldError(send: () => Promise<request.Response>, field: string, message?: string): Promise<void> {
  const before = await caseCounts(db);
  const res = await send();
  expectProblem(res, 400);
  const entry = (res.body.errors as { field: string; messages: string[] }[]).find((e) => e.field === field);
  if (!entry) throw new Error(`No error for ${field}: ${JSON.stringify(res.body)}`);
  if (message) expect(entry.messages).toContain(message);
  expect(await caseCounts(db)).toEqual(before);
}

describe('submitting a valid application', () => {
  const app = useApp();
  let paolo: string;
  beforeAll(async () => {
    paolo = await cookieFor(app(), 'paolo.tan');
  });

  it('A1: valid application saves as Submitted', async () => {
    const paoloUser = await staffUser(db, 'paolo.tan');
    const res = await submit(app(), paolo, VALID);
    expect(res.status).toBe(201);
    // Saved as Submitted, then decided in the same request (A-24): Maria 150k/24 is approved.
    expect(res.body.history[0]).toMatchObject({ action: 'APPLICATION_SUBMITTED', toStatus: 'SUBMITTED' });
    expect(res.body.status).toBe('APPROVED');
    expect(res.body).toMatchObject({
      productCode: 'PL',
      productConfigVersion: 'v1',
      applicant: { id: MARIA_ID, fullName: 'Maria Santos', birthDate: '1992-05-14' },
      amountCentavos: 15_000_000,
      tenorMonths: 24,
      declaredMonthlyIncomeCentavos: 8_500_000,
      createdBy: { id: paoloUser.id, displayName: 'Paolo Tan' },
    });
    expect(res.body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.reference).toMatch(/^PL-\d{6,}$/);
    for (const field of ['amountCentavos', 'tenorMonths', 'declaredMonthlyIncomeCentavos']) {
      expect(typeof res.body[field]).toBe('number');
    }
  });

  it('A1: the product limits are inclusive', async () => {
    for (const [amountCentavos, tenorMonths] of [
      [2_000_000, 6],
      [50_000_000, 36],
    ]) {
      const res = await submit(app(), paolo, { ...VALID, amountCentavos, tenorMonths });
      expect(res.status).toBe(201);
      expect(res.body.history[0]).toMatchObject({ action: 'APPLICATION_SUBMITTED', toStatus: 'SUBMITTED' });
    }
  });

  it('R6: the creator comes from the session', async () => {
    const andrea = await staffUser(db, 'andrea.lim');
    await expectFieldError(() => submit(app(), paolo, { ...VALID, createdBy: andrea.id }), 'createdBy');
    const res = await submit(app(), paolo, VALID);
    expect(res.status).toBe(201);
    expect(res.body.createdBy.displayName).toBe('Paolo Tan');
  });

  it('R4: only loan officers can submit applications', async () => {
    for (const username of ['rina.aquino', 'marco.bautista']) {
      const before = await caseCounts(db);
      const res = await submit(app(), await cookieFor(app(), username), VALID);
      expectProblem(res, 403);
      expect(res.body.detail).toBe('Your role does not allow this action.');
      expect(await caseCounts(db)).toEqual(before);
    }
  });

  it('B6: creating a case writes the first history entry', async () => {
    const paoloUser = await staffUser(db, 'paolo.tan');
    const res = await submit(app(), paolo, VALID).set('x-request-id', 'trace-create-0001');
    expect(res.status).toBe(201);
    // The API generates the request ID (A-29); the caller's value is only echoed back.
    const requestId = res.headers['x-request-id'] as string;
    expect(requestId).not.toBe('trace-create-0001');
    expect(res.headers['x-client-request-id']).toBe('trace-create-0001');
    expect(res.body.history[0]).toMatchObject({
      action: 'APPLICATION_SUBMITTED',
      fromStatus: null,
      toStatus: 'SUBMITTED',
      actor: { id: paoloUser.id, displayName: 'Paolo Tan', role: 'LOAN_OFFICER' },
      requestId,
    });
    expect(Number.isNaN(Date.parse(res.body.history[0].occurredAt))).toBe(false);
    const stored = await caseHistory(db, res.body.id);
    expect(stored[0]).toMatchObject({ actor_id: paoloUser.id, actor_role: 'LOAN_OFFICER', request_id: requestId });
    const [{ n }] = (await db.query("SELECT count(*)::int AS n FROM case_history WHERE request_id = 'trace-create-0001'")) as { n: number }[];
    expect(n).toBe(0);
  });

  it('P4: reserved field name in a body is refused', async () => {
    const before = await caseCounts(db);
    const bodies = [
      `{"applicantId":"${MARIA_ID}","amountCentavos":15000000,"tenorMonths":24,"declaredMonthlyIncomeCentavos":8500000,"__proto__":{"status":"APPROVED"}}`,
      `{"applicantId":"${MARIA_ID}","amountCentavos":15000000,"tenorMonths":24,"declaredMonthlyIncomeCentavos":8500000,"constructor":{"prototype":{"x":1}}}`,
      `{"applicantId":"${MARIA_ID}","amountCentavos":15000000,"tenorMonths":24,"declaredMonthlyIncomeCentavos":8500000,"applicant":{"prototype":1}}`,
    ];
    for (const raw of bodies) {
      // Raw JSON text: a JS object literal would turn "__proto__" into the prototype, not a key.
      const res = await request(app().getHttpServer())
        .post('/cases')
        .set('Cookie', paolo)
        .set('Idempotency-Key', newKey())
        .set('Content-Type', 'application/json')
        .send(raw);
      expectProblem(res, 400);
      expect(res.body.detail).toBe('The request body contains a field name that is not allowed.');
      expect(res.body.errors).toBeUndefined();
    }
    expect(await caseCounts(db)).toEqual(before);
  });

  it('P4: non-JSON application is refused with 415', async () => {
    const before = await caseCounts(db);
    const sends = [
      () => request(app().getHttpServer()).post('/cases').set('Cookie', paolo).set('Idempotency-Key', newKey()).type('form').send(VALID),
      () =>
        request(app().getHttpServer())
          .post('/cases')
          .set('Cookie', paolo)
          .set('Idempotency-Key', newKey())
          .set('Content-Type', 'text/plain')
          .send(JSON.stringify(VALID)),
      () => request(app().getHttpServer()).post('/cases').set('Cookie', paolo).set('Idempotency-Key', newKey()),
    ];
    for (const send of sends) {
      const res = await send();
      expectProblem(res, 415);
      expect(res.body.title).toBe('Unsupported content type');
    }
    expect(await caseCounts(db)).toEqual(before);
  });
});

describe('rejecting invalid applications', () => {
  const app = useApp();
  let paolo: string;
  beforeAll(async () => {
    paolo = await cookieFor(app(), 'paolo.tan');
  });

  it('A2: amount outside the limits is rejected', async () => {
    for (const amountCentavos of [1_999_900, 50_000_100]) {
      await expectFieldError(() => submit(app(), paolo, { ...VALID, amountCentavos }), 'amountCentavos', AMOUNT_MESSAGE);
    }
  });

  it('A2: tenor outside the limits is rejected', async () => {
    for (const tenorMonths of [5, 37, 12.5]) {
      await expectFieldError(() => submit(app(), paolo, { ...VALID, tenorMonths }), 'tenorMonths', TENOR_MESSAGE);
    }
  });

  it('A2: money that is not whole pesos or not an integer is rejected', async () => {
    for (const amountCentavos of [15_000_050, 15_000_000.5, '15000000']) {
      await expectFieldError(() => submit(app(), paolo, { ...VALID, amountCentavos }), 'amountCentavos', AMOUNT_MESSAGE);
    }
    for (const declaredMonthlyIncomeCentavos of [8_500_050, 0, 1_000_000_100]) {
      await expectFieldError(
        () => submit(app(), paolo, { ...VALID, declaredMonthlyIncomeCentavos }),
        'declaredMonthlyIncomeCentavos',
        INCOME_MESSAGE,
      );
    }
  });

  it('A2: missing field is rejected', async () => {
    const fields = ['applicantId', 'amountCentavos', 'tenorMonths', 'declaredMonthlyIncomeCentavos'] as const;
    for (const field of fields) {
      const body: Record<string, unknown> = { ...VALID };
      delete body[field];
      await expectFieldError(() => submit(app(), paolo, body), field);
    }
    const before = await caseCounts(db);
    const res = await submit(app(), paolo, {});
    expectProblem(res, 400);
    expect((res.body.errors as { field: string }[]).map((e) => e.field).sort()).toEqual([...fields].sort());
    expect(await caseCounts(db)).toEqual(before);
  });

  it('A2: unknown applicant is rejected', async () => {
    const unknown = '9b2d7c1e-3f4a-4b5c-8d6e-7f8091a2b3c4';
    expect(SEED_APPLICANTS.some((a) => a.id === unknown)).toBe(false);
    await expectFieldError(() => submit(app(), paolo, { ...VALID, applicantId: unknown }), 'applicantId', 'Choose an applicant from the list.');
    await expectFieldError(() => submit(app(), paolo, { ...VALID, applicantId: 'not-a-uuid' }), 'applicantId', 'Choose an applicant from the list.');
  });
});

describe('idempotent submission', () => {
  const app = useApp();
  let paolo: string;
  let andrea: string;
  beforeAll(async () => {
    paolo = await cookieFor(app(), 'paolo.tan');
    andrea = await cookieFor(app(), 'andrea.lim');
  });

  const casesWithKey = async (key: string) =>
    (await db.query(
      `SELECT count(*)::int AS cases,
         (SELECT count(*)::int FROM case_history h JOIN loan_case c2 ON c2.id = h.case_id WHERE c2.idempotency_key = $1) AS history,
         (SELECT count(*)::int FROM decision_record d JOIN loan_case c3 ON c3.id = d.case_id WHERE c3.idempotency_key = $1) AS decisions
       FROM loan_case WHERE idempotency_key = $1`,
      [key],
    )) as { cases: number; history: number }[];

  it('A1: repeated submission returns the same case', async () => {
    const first = await submit(app(), paolo, VALID, 'k-0001-abcd');
    expect(first.status).toBe(201);
    const repeat = await submit(app(), paolo, VALID, 'k-0001-abcd');
    expect(repeat.status).toBe(200);
    expect(repeat.body.id).toBe(first.body.id);
    expect(repeat.body.reference).toBe(first.body.reference);
    expect(repeat.body.status).toBe(first.body.status);
    expect(await casesWithKey('k-0001-abcd')).toEqual([{ cases: 1, history: 2, decisions: 1 }]);

    const simultaneous = await Promise.all([1, 2, 3].map(() => submit(app(), paolo, VALID, 'k-0005-abcd')));
    expect(simultaneous.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect(new Set(simultaneous.map((r) => r.body.id)).size).toBe(1);
    expect(await casesWithKey('k-0005-abcd')).toEqual([{ cases: 1, history: 2, decisions: 1 }]);
  });

  it('A1: an uppercase applicant ID repeats as the same request', async () => {
    const upper = { ...VALID, applicantId: MARIA_ID.toUpperCase() };
    expect(upper.applicantId).not.toBe(MARIA_ID);
    const first = await submit(app(), paolo, upper, 'k-0006-abcd');
    expect(first.status).toBe(201);
    expect(first.body.applicant.id).toBe(MARIA_ID);
    const repeat = await submit(app(), paolo, upper, 'k-0006-abcd');
    expect(repeat.status).toBe(200);
    expect(repeat.body.id).toBe(first.body.id);
    const lower = await submit(app(), paolo, VALID, 'k-0006-abcd');
    expect(lower.status).toBe(200);
    expect(lower.body.id).toBe(first.body.id);
    expect(await casesWithKey('k-0006-abcd')).toEqual([{ cases: 1, history: 2, decisions: 1 }]);
  });

  it('A1: same key with a different body is refused', async () => {
    expect((await submit(app(), paolo, VALID, 'k-0002-abcd')).status).toBe(201);
    const before = await caseCounts(db);
    const res = await submit(app(), paolo, { ...VALID, amountCentavos: 20_000_000 }, 'k-0002-abcd');
    expectProblem(res, 422);
    expect(res.body.detail).toBe('This Idempotency-Key was already used for a different application.');
    expect(await caseCounts(db)).toEqual(before);
  });

  it('A1: keys are scoped to the officer', async () => {
    const paoloCase = await submit(app(), paolo, VALID, 'k-0003-abcd');
    expect(paoloCase.status).toBe(201);
    const andreaCase = await submit(app(), andrea, VALID, 'k-0003-abcd');
    expect(andreaCase.status).toBe(201);
    expect(andreaCase.body.id).not.toBe(paoloCase.body.id);
    expect(andreaCase.body.createdBy.displayName).toBe('Andrea Lim');
  });

  it('A2: missing or malformed idempotency key is rejected', async () => {
    for (const key of [null, 'short', 'a'.repeat(65), 'has space!']) {
      await expectFieldError(() => submit(app(), paolo, VALID, key), 'Idempotency-Key', KEY_MESSAGE);
    }
  });

  it('A2: a key from a rejected submission stays unused', async () => {
    await expectFieldError(() => submit(app(), paolo, { ...VALID, amountCentavos: 60_000_000 }, 'k-0004-abcd'), 'amountCentavos');
    const res = await submit(app(), paolo, VALID, 'k-0004-abcd');
    expect(res.status).toBe(201);
    expect(await casesWithKey('k-0004-abcd')).toEqual([{ cases: 1, history: 2, decisions: 1 }]);
  });
});
