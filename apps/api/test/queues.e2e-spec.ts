import { type INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import { EntityManager } from 'typeorm';
import { Disbursement } from '../src/booking/disbursement.entity';
import { SEED_APPLICANTS } from '../src/database/seed/applicants';
import { accept, approve, ok, prepare, retryDisbursement, setFault, signedCase, submitMaria, withTimeout } from './booking';
import { caseStatus, insertCaseInStatus, staffUser } from './cases';
import { openTestDataSource, resetTestDatabase } from './db';
import { cookieFor, createTestApp, expectProblem } from './helpers';
import {
  approveReferral,
  approvedJoelCounter,
  AS_REQUESTED,
  DECLINE_REC,
  JOEL_COUNTER,
  pendingApproval,
  recommend,
  referredJoel,
  referredMaria400,
} from './referrals';

const ID = (name: string) => SEED_APPLICANTS.find((a) => a.fullName === name)!.id;
let keySeq = 0;

describe('work queues (e2e)', () => {
  let app: INestApplication;
  let paolo: string;
  let andrea: string;

  beforeAll(async () => {
    await resetTestDatabase();
    app = await createTestApp();
    paolo = await cookieFor(app, 'paolo.tan');
    andrea = await cookieFor(app, 'andrea.lim');
  });

  afterAll(async () => {
    await app.close();
  });

  const submit = (cookie: string, applicant: string, pesos: number, tenorMonths: number, incomePesos: number) =>
    request(app.getHttpServer())
      .post('/cases')
      .set('Cookie', cookie)
      .set('Idempotency-Key', `queue-${Date.now()}-${++keySeq}`)
      .send({ applicantId: ID(applicant), amountCentavos: pesos * 100, tenorMonths, declaredMonthlyIncomeCentavos: incomePesos * 100 })
      .expect(201);

  it("D4: a referred case appears in its officer's referrals queue", async () => {
    const joel = await submit(paolo, 'Joel Reyes', 200_000, 36, 45_000);
    const maria = await submit(paolo, 'Maria Santos', 150_000, 24, 85_000);
    const andreaJoel = await submit(andrea, 'Joel Reyes', 200_000, 36, 45_000);
    expect([joel.body.status, maria.body.status, andreaJoel.body.status]).toEqual(['REFERRED', 'APPROVED', 'REFERRED']);

    const res = await request(app.getHttpServer()).get('/queues/referrals').set('Cookie', paolo).expect(200);
    expect(res.body.count).toBe(1);
    expect(res.body.items).toEqual([
      {
        id: joel.body.id,
        reference: joel.body.reference,
        applicantName: 'Joel Reyes',
        amountCentavos: 20_000_000,
        tenorMonths: 36,
        reasons: [
          { code: 'SCORE_GREY_ZONE', label: 'Credit score is in the 600 to 699 review band' },
          { code: 'THIN_FILE', label: 'Thin bureau file: too little credit history to score confidently' },
        ],
        decidedAt: expect.any(String),
      },
    ]);

    // Approvals stay empty until the referral-approval change; an approved, unsigned case is not in the bookings queue.
    const rina = await cookieFor(app, 'rina.aquino');
    const marco = await cookieFor(app, 'marco.bautista');
    expect((await request(app.getHttpServer()).get('/queues/approvals').set('Cookie', rina).expect(200)).body).toEqual({ items: [], count: 0 });
    expect((await request(app.getHttpServer()).get('/queues/bookings').set('Cookie', marco).expect(200)).body).toEqual({ items: [], count: 0 });
  });
});

describe('bookings queue (e2e)', () => {
  withTimeout('200');
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('B2: the bookings queue shows each stage', async () => {
    const [paolo, marco, ella, admin] = await Promise.all(['paolo.tan', 'marco.bautista', 'ella.reyes', 'test.admin'].map((u) => cookieFor(app, u)));
    const before = (await request(app.getHttpServer()).get('/queues/bookings').set('Cookie', ella).expect(200)).body.count as number;
    expect(before).toBe(0);

    const signed = await signedCase(app, paolo);
    const prepared = await signedCase(app, paolo, { maker: marco });
    const failing = await signedCase(app, paolo, { maker: marco });
    await setFault(app, admin, 'core', 'outage');
    try {
      expect((await approve(app, ella, failing)).body.status).toBe('BOOKING_FAILED');
    } finally {
      await setFault(app, admin, 'core', 'none');
    }
    const unsigned = await submitMaria(app, paolo);
    const disbursed = await signedCase(app, paolo, { maker: marco });
    expect((await approve(app, ella, disbursed)).body.status).toBe('DISBURSED');

    const db = await openTestDataSource();
    const marcoId = await staffUser(db, 'marco.bautista').finally(() => db.destroy());
    const res = await request(app.getHttpServer()).get('/queues/bookings').set('Cookie', ella).expect(200);
    expect(res.body.count).toBe(3);
    const byId = Object.fromEntries((res.body.items as { id: string }[]).map((i) => [i.id, i]));
    expect(byId[signed]).toMatchObject({ stage: 'READY_TO_PREPARE', status: 'SIGNED', applicantName: 'Maria Santos', amountCentavos: 15_000_000, tenorMonths: 24, preparedBy: null });
    expect(byId[prepared]).toMatchObject({ stage: 'AWAITING_CHECK', status: 'PENDING_BOOKING_CHECK', preparedBy: { id: marcoId.id, displayName: 'Marco Bautista' } });
    expect(byId[failing]).toMatchObject({ stage: 'EXCEPTION', status: 'BOOKING_FAILED' });
    expect(byId[unsigned.id]).toBeUndefined();
    expect(byId[disbursed]).toBeUndefined();
    expect(res.body.items[0].id).toBe(failing); // newest change first
  });
});

describe('referrals queue after a recommendation (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    await resetTestDatabase();
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('V2: a recommended case leaves the referrals queue', async () => {
    const paolo = await cookieFor(app, 'paolo.tan');
    const id = await referredJoel(app, paolo);
    const queue = () => request(app.getHttpServer()).get('/queues/referrals').set('Cookie', paolo).expect(200);
    expect((await queue()).body.count).toBe(1);
    ok(await recommend(app, paolo, id, AS_REQUESTED));
    expect((await queue()).body).toEqual({ items: [], count: 0 });
  });
});

describe('approvals queue (e2e)', () => {
  withTimeout('200');
  let app: INestApplication;
  let paolo: string;
  let rina: string;
  let jose: string;

  beforeAll(async () => {
    await resetTestDatabase();
    app = await createTestApp();
    [paolo, rina, jose] = await Promise.all(['paolo.tan', 'rina.aquino', 'jose.santos'].map((u) => cookieFor(app, u)));
  });

  afterAll(async () => {
    await app.close();
  });

  const approvals = async (cookie: string) => (await request(app.getHttpServer()).get('/queues/approvals').set('Cookie', cookie).expect(200)).body;

  it('V4: both approvers see the case, flagged for Jose only', async () => {
    const maria = await pendingApproval(app, paolo, referredMaria400(app, paolo));
    const joel = await pendingApproval(app, paolo, referredJoel(app, paolo), JOEL_COUNTER);
    const forRina = await approvals(rina);
    const forJose = await approvals(jose);
    expect(forRina.count).toBe(2);
    expect(forJose.count).toBe(2);
    expect(forRina.items.map((i: { id: string }) => i.id)).toEqual([maria, joel]);
    expect(forJose.items.map((i: { id: string }) => i.id)).toEqual([maria, joel]);
    expect(forRina.items.map((i: { approvable: boolean }) => i.approvable)).toEqual([true, true]);
    expect(forJose.items.map((i: { approvable: boolean; notApprovableReason: string | null }) => [i.approvable, i.notApprovableReason])).toEqual([
      [false, 'ABOVE_AUTHORITY'],
      [true, null],
    ]);
    expect(forRina.items[1]).toEqual(
      expect.objectContaining({
        reference: expect.stringMatching(/^PL-/),
        applicantName: 'Joel Reyes',
        requested: { amountCentavos: 20_000_000, tenorMonths: 36 },
        recommendation: expect.objectContaining({
          kind: 'COUNTER_OFFER',
          amountCentavos: 12_000_000,
          tenorMonths: 36,
          overrideReason: { code: 'THIN_FILE_REDUCE_EXPOSURE', label: 'Thin file: reduce exposure' },
          recommendedBy: expect.objectContaining({ displayName: 'Paolo Tan' }),
        }),
        score: 612,
        grade: 'C',
      }),
    );
    // Leave the queue empty for the next tests.
    ok(await approveReferral(app, rina, maria));
    ok(await approveReferral(app, rina, joel));
  });

  it('V3: a decline recommendation is listed as decline only', async () => {
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo), DECLINE_REC);
    const item = (await approvals(rina)).items.find((i: { id: string }) => i.id === id);
    expect(item).toEqual(
      expect.objectContaining({
        recommendation: expect.objectContaining({ kind: 'DECLINE', overrideReason: { code: 'INCOME_NOT_SUFFICIENT', label: expect.any(String) } }),
        approvable: false,
        notApprovableReason: 'DECLINE_RECOMMENDED',
      }),
    );
  });

  it('V3: a decided case leaves the approvals queue', async () => {
    const id = await pendingApproval(app, paolo, referredJoel(app, paolo));
    expect((await approvals(rina)).items.map((i: { id: string }) => i.id)).toContain(id);
    ok(await approveReferral(app, rina, id));
    expect((await approvals(rina)).items.map((i: { id: string }) => i.id)).not.toContain(id);
  });
});

describe('bookings queue after referral approval and a crash (e2e)', () => {
  withTimeout('200');
  let app: INestApplication;

  beforeAll(async () => {
    await resetTestDatabase();
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const bookings = async (cookie: string) => (await request(app.getHttpServer()).get('/queues/bookings').set('Cookie', cookie).expect(200)).body;

  it('X2: a booked case without a disbursement is an exception', async () => {
    const db = await openTestDataSource();
    try {
      const [paolo, marco, ella] = await Promise.all(['paolo.tan', 'marco.bautista', 'ella.reyes'].map((u) => cookieFor(app, u)));
      const id = await signedCase(app, paolo, { maker: marco });
      // The API stops between the two steps of one approval: the disbursement insert fails once (as in loan-booking B4).
      const original = EntityManager.prototype.insert;
      let failed = false;
      const spy = jest.spyOn(EntityManager.prototype, 'insert').mockImplementation(function (this: EntityManager, target: unknown, ...rest: unknown[]) {
        if (target === Disbursement && !failed) {
          failed = true;
          throw new Error('test: the disbursement insert fails once');
        }
        return (original as (...a: unknown[]) => ReturnType<EntityManager['insert']>).call(this, target, ...rest);
      } as EntityManager['insert']);
      const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      try {
        expectProblem(await approve(app, ella, id), 500);
      } finally {
        spy.mockRestore();
        error.mockRestore();
      }
      expect(await caseStatus(db, id)).toBe('BOOKED');
      const item = (await bookings(ella)).items.find((i: { id: string }) => i.id === id);
      expect(item).toEqual(expect.objectContaining({ stage: 'EXCEPTION', status: 'BOOKED' }));

      expect(ok(await retryDisbursement(app, ella, id)).status).toBe('DISBURSED');
      expect((await bookings(ella)).items.map((i: { id: string }) => i.id)).not.toContain(id);
    } finally {
      await db.destroy();
    }
  });

  it('B5: the bookings queue shows the approved counter-offer amount', async () => {
    const [paolo, rina, marco] = await Promise.all(['paolo.tan', 'rina.aquino', 'marco.bautista'].map((u) => cookieFor(app, u)));
    const id = await approvedJoelCounter(app, paolo, rina);
    ok(await accept(app, paolo, id));
    const item = (await bookings(marco)).items.find((i: { id: string }) => i.id === id);
    expect(item).toEqual(expect.objectContaining({ stage: 'READY_TO_PREPARE', amountCentavos: 12_000_000, tenorMonths: 36 }));
    // Still the signed terms once prepared.
    ok(await prepare(app, marco, id));
    expect((await bookings(marco)).items.find((i: { id: string }) => i.id === id)).toEqual(expect.objectContaining({ amountCentavos: 12_000_000 }));
  });
});

describe('approvals queue with a pending case and no recommendation (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    await resetTestDatabase();
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('V3: a pending case without a recommendation is left out of the approvals queue with a trace', async () => {
    const db = await openTestDataSource();
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      // A state the API cannot create: Pending approval with no recommendation, set up by SQL.
      const id = await insertCaseInStatus(db, 'PENDING_APPROVAL', (await staffUser(db, 'paolo.tan')).id);
      const rina = await cookieFor(app, 'rina.aquino');
      const body = (await request(app.getHttpServer()).get('/queues/approvals').set('Cookie', rina).expect(200)).body;
      expect(body.items.map((i: { id: string }) => i.id)).not.toContain(id);
      const lines = warn.mock.calls.map((args) => args.map(String).join(' ')).filter((l) => l.includes(id));
      expect(lines).toHaveLength(1);
      for (const secret of ['Maria', 'Santos', '15000000']) expect(lines[0]).not.toContain(secret);
    } finally {
      warn.mockRestore();
      await db.destroy();
    }
  });
});

