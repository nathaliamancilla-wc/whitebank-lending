import { type INestApplication, Logger } from '@nestjs/common';
import { E_SIGNATURE_PORT } from '@whitebank/contracts';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import type { ESignatureSimulator } from '../src/simulators/e-signature/e-signature.simulator';
import { accept, countRows, declineOffer, historyActions, ok, readCase, setFault, submitCase, submitMaria, withTimeout } from './booking';
import { caseStatus, insertCaseInStatus, staffUser } from './cases';
import { openTestDataSource, resetTestDatabase } from './db';
import { cookieFor, createTestApp, expectProblem } from './helpers';
import { approvedJoelCounter, declineReferral, JOEL_COUNTER_OFFER, pendingApproval, referredJoel } from './referrals';

/** loan-offers spec: the offer and the simulated borrower's answer. */

let db: DataSource;

beforeAll(async () => {
  await resetTestDatabase();
  db = await openTestDataSource();
});

afterAll(async () => {
  await db.destroy();
});

describe('offer and simulated borrower action', () => {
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

  it("B5: Maria's auto-approved case shows its offer", async () => {
    const c = await submitMaria(app, paolo);
    expect(c.status).toBe('APPROVED');
    const body = ok(await readCase(app, paolo, c.id));
    expect(body.offer).toEqual({
      amountCentavos: 15_000_000,
      tenorMonths: 24,
      grade: 'A',
      monthlyRateBp: 120,
      interestCentavos: 4_320_000,
      totalRepayableCentavos: 19_320_000,
      monthlyInstallmentCentavos: 805_000, // estimated (A-86)
      lastInstallmentCentavos: 805_000,
      acceptance: null,
    });
  });

  it('B5: a referred or declined case has no offer', async () => {
    const joel = await submitCase(app, paolo, 'Joel Reyes', 200_000, 36, 45_000);
    const ramon = await submitCase(app, paolo, 'Ramon Cruz', 50_000, 12, 60_000);
    expect([joel.status, ramon.status]).toEqual(['REFERRED', 'AUTO_DECLINED']);
    expect(joel.offer).toBeNull();
    expect(ramon.offer).toBeNull();
    expect(joel.bookingChecklist).toBeNull();
  });

  it('B6: acceptance and signature move the case to Signed', async () => {
    const c = await submitMaria(app, paolo);
    const paoloId = (await staffUser(db, 'paolo.tan')).id;
    const body = ok(await accept(app, paolo, c.id));
    expect(body.status).toBe('SIGNED');
    expect(body.offer).toMatchObject({ amountCentavos: 15_000_000, tenorMonths: 24, grade: 'A', monthlyRateBp: 120, interestCentavos: 4_320_000 });
    expect(body.offer.acceptance).toEqual({
      envelopeId: expect.stringMatching(/^SIM-ENV-[0-9A-F]{10}$/),
      signedAt: expect.any(String),
      recordedBy: { id: paoloId, displayName: 'Paolo Tan' },
      simulated: true,
    });
    const last = body.history.at(-1);
    expect(last).toMatchObject({ action: 'OFFER_ACCEPTED_AND_SIGNED', fromStatus: 'APPROVED', toStatus: 'SIGNED', actor: { id: paoloId, role: 'LOAN_OFFICER' } });
  });

  it('B6: a stored signature cannot be changed or removed', async () => {
    const c = await submitMaria(app, paolo);
    ok(await accept(app, paolo, c.id));
    await expect(db.query('UPDATE offer_acceptance SET amount_centavos = 1 WHERE case_id = $1', [c.id])).rejects.toThrow('offer_acceptance is append-only');
    await expect(db.query('DELETE FROM offer_acceptance WHERE case_id = $1', [c.id])).rejects.toThrow('offer_acceptance is append-only');
    await expect(db.query('TRUNCATE offer_acceptance')).rejects.toThrow('offer_acceptance is append-only');
    const [row] = (await db.query('SELECT amount_centavos FROM offer_acceptance WHERE case_id = $1', [c.id])) as { amount_centavos: string }[];
    expect(row.amount_centavos).toBe('15000000');
  });

  it('B7: acceptance outside Approved is a conflict', async () => {
    const signed = await submitMaria(app, paolo);
    ok(await accept(app, paolo, signed.id));
    const referred = await submitCase(app, paolo, 'Joel Reyes', 200_000, 36, 45_000);
    for (const id of [signed.id, referred.id]) {
      const before = await historyActions(db, id);
      expectProblem(await accept(app, paolo, id), 409);
      expect(await historyActions(db, id)).toEqual(before);
    }
    expect(await caseStatus(db, signed.id)).toBe('SIGNED');
    expect(await caseStatus(db, referred.id)).toBe('REFERRED');
    expect(await countRows(db, 'offer_acceptance', signed.id)).toBe(1);
    expect(await countRows(db, 'offer_acceptance', referred.id)).toBe(0);
  });

  it('R4: only the creating officer records the borrower’s answer', async () => {
    const c = await submitMaria(app, paolo);
    const andrea = await cookieFor(app, 'andrea.lim');
    const refused = await accept(app, andrea, c.id);
    expectProblem(refused, 404);
    expect(refused.body.detail).toBe('Case not found.');
    for (const user of ['marco.bautista', 'rina.aquino']) {
      const res = await accept(app, await cookieFor(app, user), c.id);
      expectProblem(res, 403);
      expect(res.body.detail).toBe('Your role does not allow this action.');
    }
    expect(await caseStatus(db, c.id)).toBe('APPROVED');
    expect(await historyActions(db, c.id)).toEqual(['APPLICATION_SUBMITTED', 'DECISION_AUTO_APPROVED']);
  });

  it('P4: acceptance takes an empty JSON body only', async () => {
    const c = await submitMaria(app, paolo);
    const form = await request(app.getHttpServer()).post(`/cases/${c.id}/offer/acceptance`).set('Cookie', paolo).type('form').send({ a: '1' });
    expectProblem(form, 415);
    const extra = await request(app.getHttpServer()).post(`/cases/${c.id}/offer/acceptance`).set('Cookie', paolo).send({ amountCentavos: 1 });
    expectProblem(extra, 400);
    expect(await caseStatus(db, c.id)).toBe('APPROVED');
  });

  it('U2: e-signature outage keeps the case Approved', async () => {
    const c = await submitMaria(app, paolo);
    await setFault(app, admin, 'e-signature', 'outage');
    try {
      const res = await accept(app, paolo, c.id);
      expectProblem(res, 503);
      expect(res.body.detail).toBe('The e-signature service is unavailable. Try again.');
    } finally {
      await setFault(app, admin, 'e-signature', 'none');
    }
    expect(await caseStatus(db, c.id)).toBe('APPROVED');
    expect(await historyActions(db, c.id)).toEqual(['APPLICATION_SUBMITTED', 'DECISION_AUTO_APPROVED']);
    expect(ok(await readCase(app, paolo, c.id)).offer.acceptance).toBeNull();
  });

  it('P3: an e-signature outage is logged as a warning', async () => {
    const c = await submitMaria(app, paolo);
    const { id: paoloId } = await staffUser(db, 'paolo.tan');
    await setFault(app, admin, 'e-signature', 'outage');
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    let res: request.Response;
    let warnCalls: unknown[][];
    let errorCalls: unknown[][];
    try {
      res = await accept(app, paolo, c.id);
    } finally {
      // Copy the calls first: mockRestore clears them.
      warnCalls = [...warn.mock.calls];
      errorCalls = [...error.mock.calls];
      warn.mockRestore();
      error.mockRestore();
      await setFault(app, admin, 'e-signature', 'none');
    }
    expectProblem(res, 503);
    expect(errorCalls).toEqual([]);
    const requestId = String(res.headers['x-request-id']);
    // The error handler's line (OffersService also writes its own warn line with the case ID and reason).
    const handlerLines = warnCalls.filter((call) => String(call[0]).includes('/cases/:id/offer/acceptance'));
    expect(handlerLines).toHaveLength(1);
    expect(handlerLines[0]).toHaveLength(1);
    const line = String(handlerLines[0][0]);
    expect(line).toContain(requestId);
    expect(line).toContain(' 503 ');
    expect(line).toContain(`user=${paoloId}`);
    expect(line).not.toContain('    at ');
    for (const personal of ['Maria Santos', '1992-05-14', '8500000', '15000000']) expect(line).not.toContain(personal);
  });

  it('U2: a retry after a lost e-signature reply returns the original envelope', async () => {
    const c = await submitMaria(app, paolo);
    const esign = app.get<ESignatureSimulator>(E_SIGNATURE_PORT);
    await setFault(app, admin, 'e-signature', 'timeout');
    try {
      expectProblem(await accept(app, paolo, c.id), 503);
    } finally {
      await setFault(app, admin, 'e-signature', 'none');
    }
    const heldDuringTimeout = esign.recordFor(`esign-${c.id}`);
    expect(heldDuringTimeout).toBeDefined();
    expect(await caseStatus(db, c.id)).toBe('APPROVED');
    const body = ok(await accept(app, paolo, c.id));
    expect(body.status).toBe('SIGNED');
    expect(body.offer.acceptance.envelopeId).toBe(heldDuringTimeout!.envelopeId);
  });

  it('B6: a declined offer closes the case', async () => {
    const c = await submitMaria(app, paolo);
    const body = ok(await declineOffer(app, paolo, c.id));
    expect(body.status).toBe('OFFER_DECLINED');
    expect(body.history.at(-1)).toMatchObject({ action: 'OFFER_DECLINED', fromStatus: 'APPROVED', toStatus: 'OFFER_DECLINED' });
    expect(body.offer).toMatchObject({ amountCentavos: 15_000_000, acceptance: null }); // the terms that were declined
    expectProblem(await accept(app, paolo, c.id), 409);
    expect(await countRows(db, 'offer_acceptance', c.id)).toBe(0);
  });

  it('B7: declining outside Approved is a conflict', async () => {
    const signed = await submitMaria(app, paolo);
    ok(await accept(app, paolo, signed.id));
    const referred = await submitCase(app, paolo, 'Joel Reyes', 200_000, 36, 45_000);
    const declined = await submitMaria(app, paolo);
    ok(await declineOffer(app, paolo, declined.id));
    for (const [id, status] of [[signed.id, 'SIGNED'], [referred.id, 'REFERRED'], [declined.id, 'OFFER_DECLINED']]) {
      const before = await historyActions(db, id);
      expectProblem(await declineOffer(app, paolo, id), 409);
      expect(await caseStatus(db, id)).toBe(status);
      expect(await historyActions(db, id)).toEqual(before);
    }
  });

  it('R4: only the creating officer records the decline', async () => {
    const c = await submitMaria(app, paolo);
    const refused = await declineOffer(app, await cookieFor(app, 'andrea.lim'), c.id);
    expectProblem(refused, 404);
    expect(refused.body.detail).toBe('Case not found.');
    for (const user of ['marco.bautista', 'rina.aquino']) expectProblem(await declineOffer(app, await cookieFor(app, user), c.id), 403);
    expect(await caseStatus(db, c.id)).toBe('APPROVED');
    expect(await historyActions(db, c.id)).toEqual(['APPLICATION_SUBMITTED', 'DECISION_AUTO_APPROVED']);
  });

  it('an approved case with no approved decision cannot be signed (no offer terms)', async () => {
    // Test setup only: Approved by SQL without a decision record.
    const id = await insertCaseInStatus(db, 'APPROVED', (await staffUser(db, 'paolo.tan')).id);
    expectProblem(await accept(app, paolo, id), 409);
    expect(await caseStatus(db, id)).toBe('APPROVED');
  });
});

describe('offer of an approved referral', () => {
  withTimeout('200');
  let app: INestApplication;
  let paolo: string;
  let rina: string;
  beforeAll(async () => {
    await resetTestDatabase();
    app = await createTestApp();
    [paolo, rina] = await Promise.all(['paolo.tan', 'rina.aquino'].map((u) => cookieFor(app, u)));
  });
  afterAll(async () => {
    await app.close();
  });

  it('B5: an approved counter-offer becomes the offer', async () => {
    const id = await approvedJoelCounter(app, paolo, rina);
    const c = ok(await readCase(app, paolo, id));
    expect(c.status).toBe('APPROVED');
    expect(c.offer).toEqual({ ...JOEL_COUNTER_OFFER, acceptance: null });
    expect(c.amountCentavos).toBe(20_000_000);
  });

  it('B3: the estimated installments add up to the total', async () => {
    const id = await approvedJoelCounter(app, paolo, rina);
    for (const c of [ok(await readCase(app, paolo, id)), ok(await accept(app, paolo, id))]) {
      expect([c.offer.monthlyInstallmentCentavos, c.offer.lastInstallmentCentavos]).toEqual([525_333, 525_345]);
      expect(c.offer.monthlyInstallmentCentavos * 35 + c.offer.lastInstallmentCentavos).toBe(c.offer.totalRepayableCentavos);
    }
  });

  it('B5: a case awaiting approval or declined by the approver has no offer', async () => {
    const pending = await pendingApproval(app, paolo, referredJoel(app, paolo));
    const declined = await pendingApproval(app, paolo, referredJoel(app, paolo));
    ok(await declineReferral(app, rina, declined, 'Not now'));
    for (const id of [pending, declined]) {
      const c = ok(await readCase(app, paolo, id));
      expect(c.offer).toBeNull();
      expect(c.bookingChecklist).toBeNull();
    }
  });

  it('B5: the signed counter-offer keeps its terms', async () => {
    const id = await approvedJoelCounter(app, paolo, rina);
    const c = ok(await accept(app, paolo, id));
    expect(c.status).toBe('SIGNED');
    expect(c.offer).toEqual({ ...JOEL_COUNTER_OFFER, acceptance: expect.objectContaining({ simulated: true }) });
    const [row] = (await db.query('SELECT amount_centavos, tenor_months, monthly_rate_bp, interest_centavos FROM offer_acceptance WHERE case_id = $1', [id])) as Record<string, string>[];
    expect(row).toEqual({ amount_centavos: '12000000', tenor_months: 36, monthly_rate_bp: 160, interest_centavos: '6912000' });
  });

  it('R4: the approver who approved a referral cannot answer for the borrower', async () => {
    const id = await approvedJoelCounter(app, paolo, rina);
    expect(ok(await readCase(app, rina, id)).status).toBe('APPROVED');
    expectProblem(await accept(app, rina, id), 403);
    expectProblem(await declineOffer(app, rina, id), 403);
    expect(await caseStatus(db, id)).toBe('APPROVED');
  });
});
