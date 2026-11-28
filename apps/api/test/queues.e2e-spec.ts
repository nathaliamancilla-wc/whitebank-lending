import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { SEED_APPLICANTS } from '../src/database/seed/applicants';
import { approve, setFault, signedCase, submitMaria, withTimeout } from './booking';
import { staffUser } from './cases';
import { openTestDataSource, resetTestDatabase } from './db';
import { cookieFor, createTestApp } from './helpers';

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
    const [paolo, marco, ella] = await Promise.all(['paolo.tan', 'marco.bautista', 'ella.reyes'].map((u) => cookieFor(app, u)));
    const before = (await request(app.getHttpServer()).get('/queues/bookings').set('Cookie', ella).expect(200)).body.count as number;
    expect(before).toBe(0);

    const signed = await signedCase(app, paolo);
    const prepared = await signedCase(app, paolo, { maker: marco });
    const failing = await signedCase(app, paolo, { maker: marco });
    await setFault(app, ella, 'core', 'outage');
    try {
      expect((await approve(app, ella, failing)).body.status).toBe('BOOKING_FAILED');
    } finally {
      await setFault(app, ella, 'core', 'none');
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
