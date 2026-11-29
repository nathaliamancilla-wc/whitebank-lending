import { type INestApplication, Logger } from '@nestjs/common';
import { CORE_BANKING_PORT, DISBURSEMENT_PORT } from '@whitebank/contracts';
import request from 'supertest';
import { type DataSource, EntityManager } from 'typeorm';
import { Disbursement } from '../src/booking/disbursement.entity';
import type { CoreSimulator } from '../src/simulators/core/core.simulator';
import type { DisbursementSimulator } from '../src/simulators/disbursement/disbursement.simulator';
import {
  accept,
  ALL_CHECKED,
  approve,
  countRows,
  historyActions,
  ok,
  prepare,
  readCase,
  reject,
  retryBooking,
  retryDisbursement,
  setFault,
  signedCase,
  submitMaria,
  withTimeout,
} from './booking';
import { caseStatus, insertCaseInStatus, staffUser } from './cases';
import { openTestDataSource, resetTestDatabase } from './db';
import { cookieFor, createTestApp, expectProblem } from './helpers';
import { approvedJoelCounter } from './referrals';

/** loan-booking spec: checklist, maker-checker, core, disbursement, failures and retries. */

let db: DataSource;

beforeAll(async () => {
  await resetTestDatabase();
  db = await openTestDataSource();
});

afterAll(async () => {
  await db.destroy();
});

const MAKER_DETAIL = 'You prepared this booking, so another loan operations user must check it.';

describe('checklist, prepare and reject', () => {
  withTimeout('200');
  let app: INestApplication;
  let paolo: string;
  let marco: string;
  let ella: string;
  beforeAll(async () => {
    app = await createTestApp();
    [paolo, marco, ella] = await Promise.all(['paolo.tan', 'marco.bautista', 'ella.reyes'].map((u) => cookieFor(app, u)));
  });
  afterAll(async () => {
    await app.close();
  });

  it('B1: a signed case passes every checklist item', async () => {
    const id = await signedCase(app, paolo);
    const body = ok(await readCase(app, marco, id));
    expect(body.bookingChecklist).toEqual([
      { key: 'decisionComplete', label: 'Decision or approval complete', passed: true },
      { key: 'offerAccepted', label: 'Offer accepted', passed: true },
      { key: 'documentsSigned', label: 'Documents signed', passed: true },
    ]);
  });

  it('B1: an unsigned case fails the signature items', async () => {
    const c = await submitMaria(app, paolo);
    const body = ok(await readCase(app, marco, c.id));
    expect(body.bookingChecklist.map((i: { passed: boolean }) => i.passed)).toEqual([true, false, false]);
  });

  it('B1: the maker prepares a signed case', async () => {
    const id = await signedCase(app, paolo);
    const marcoId = (await staffUser(db, 'marco.bautista')).id;
    const body = ok(await prepare(app, marco, id));
    expect(body.status).toBe('PENDING_BOOKING_CHECK');
    expect(body.booking).toMatchObject({ preparedBy: { id: marcoId, displayName: 'Marco Bautista' }, check: null });
    expect(body.booking.checklist.every((i: { passed: boolean }) => i.passed)).toBe(true);
    expect(body.history.at(-1)).toMatchObject({
      action: 'BOOKING_PREPARED',
      fromStatus: 'SIGNED',
      toStatus: 'PENDING_BOOKING_CHECK',
      actor: { id: marcoId, role: 'LOAN_OPERATIONS' },
    });
  });

  it('B1: an unconfirmed checklist item is refused', async () => {
    const id = await signedCase(app, paolo);
    const unticked = await prepare(app, marco, id, { checklist: { decisionComplete: true, offerAccepted: true, documentsSigned: false } });
    expectProblem(unticked, 400);
    expect(unticked.body.errors).toEqual([{ field: 'checklist.documentsSigned', messages: ['Confirm this checklist item.'] }]);
    const missing = await prepare(app, marco, id, {});
    expectProblem(missing, 400);
    expect(missing.body.errors.map((e: { field: string }) => e.field)).toEqual(['checklist']);
    const extra = await prepare(app, marco, id, { checklist: { ...ALL_CHECKED.checklist, approvedBy: 'me' } });
    expectProblem(extra, 400);
    expect(await caseStatus(db, id)).toBe('SIGNED');
    expect(await countRows(db, 'booking_preparation', id)).toBe(0);
  });

  it('B1: a case that is not signed cannot be prepared', async () => {
    const c = await submitMaria(app, paolo);
    const before = await historyActions(db, c.id);
    const res = await prepare(app, marco, c.id);
    expectProblem(res, 409);
    expect(res.body.detail).toBe('Only a signed case can be prepared for booking.');
    expect(await caseStatus(db, c.id)).toBe('APPROVED');
    expect(await historyActions(db, c.id)).toEqual(before);
    expect(await countRows(db, 'booking_preparation', c.id)).toBe(0);
  });

  it('B2: a rejected booking returns to Signed', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    const ellaId = (await staffUser(db, 'ella.reyes')).id;
    const body = ok(await reject(app, ella, id, 'Signature date unclear'));
    expect(body.status).toBe('SIGNED');
    expect(body.booking.check).toMatchObject({ checkedBy: { id: ellaId, displayName: 'Ella Reyes' }, outcome: 'REJECTED', reason: 'Signature date unclear' });
    expect(body.history.at(-1)).toMatchObject({ action: 'BOOKING_REJECTED', fromStatus: 'PENDING_BOOKING_CHECK', toStatus: 'SIGNED' });
    expect(body.loanAccount).toBeNull();
    expect(await countRows(db, 'booking_attempt', id)).toBe(0);
    const again = ok(await prepare(app, marco, id));
    expect(again.status).toBe('PENDING_BOOKING_CHECK');
    expect(again.booking.check).toBeNull(); // the new preparation has no check yet
  });

  it('B2: a rejection needs a reason', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    for (const reason of [undefined, '   ', 'x'.repeat(501)]) {
      const res = await reject(app, ella, id, reason);
      expectProblem(res, 400);
      expect(res.body.errors.map((e: { field: string }) => e.field)).toEqual(['reason']);
    }
    expect(await caseStatus(db, id)).toBe('PENDING_BOOKING_CHECK');
  });

  it('B7: rejecting outside Pending booking check is a conflict', async () => {
    const signed = await signedCase(app, paolo);
    const disbursed = await insertCaseInStatus(db, 'DISBURSED', (await staffUser(db, 'paolo.tan')).id);
    for (const [id, status] of [[signed, 'SIGNED'], [disbursed, 'DISBURSED']]) {
      expectProblem(await reject(app, ella, id, 'Not needed'), 409);
      expect(await caseStatus(db, id)).toBe(status);
    }
  });
});

describe('approve, book, disburse, fail and retry', () => {
  withTimeout('200');
  let app: INestApplication;
  let paolo: string;
  let marco: string;
  let ella: string;
  let admin: string;
  let core: CoreSimulator;
  let disb: DisbursementSimulator;
  beforeAll(async () => {
    app = await createTestApp();
    [paolo, marco, ella, admin] = await Promise.all(['paolo.tan', 'marco.bautista', 'ella.reyes', 'test.admin'].map((u) => cookieFor(app, u)));
    core = app.get<CoreSimulator>(CORE_BANKING_PORT);
    disb = app.get<DisbursementSimulator>(DISBURSEMENT_PORT);
  }, 15_000); // parallel bcrypt sign-ins can pass Jest's 5 s hook default on a slow CI runner
  afterAll(async () => {
    await app.close();
  });

  /** Runs `fn` with a simulator in `fault`, always switching it back to none. */
  async function withFault<T>(name: string, fault: string, fn: () => Promise<T>): Promise<T> {
    await setFault(app, admin, name, fault);
    try {
      return await fn();
    } finally {
      await setFault(app, admin, name, 'none');
    }
  }

  const attempts = async (id: string) => ok(await readCase(app, marco, id)).bookingAttempts as Record<string, any>[];

  it("R5: the maker's own approval is refused", async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    const marcoId = (await staffUser(db, 'marco.bautista')).id;
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      const approved = await approve(app, marco, id);
      expectProblem(approved, 403);
      expect(approved.body.detail).toBe(MAKER_DETAIL);
      const rejected = await reject(app, marco, id, 'Changed my mind');
      expectProblem(rejected, 403);
      expect(rejected.body.detail).toBe(MAKER_DETAIL);
      const lines = warn.mock.calls.map((c) => c.map(String).join(' ')).filter((l) => l.includes('maker refused'));
      expect(lines).toHaveLength(2);
      expect(lines[0]).toContain(approved.body.requestId);
      expect(lines[0]).toContain('/cases/:id/booking/approval');
      expect(lines[0]).toContain(`user=${marcoId}`);
      expect(lines[0]).toContain(`case=${id}`);
      expect(lines.join(' ')).not.toMatch(/Marco|Maria|Santos|15000000/);
    } finally {
      warn.mockRestore();
    }
    expect(await caseStatus(db, id)).toBe('PENDING_BOOKING_CHECK');
    expect((await historyActions(db, id)).at(-1)).toBe('BOOKING_PREPARED');
    expect(await countRows(db, 'booking_attempt', id)).toBe(0);
    expect(await countRows(db, 'booking_check', id)).toBe(0);
    expect(core.recordFor(`book-${id}`)).toBeUndefined();
  });

  it('R5: roles swapped, the rule still holds', async () => {
    const id = await signedCase(app, paolo, { maker: ella });
    expectProblem(await approve(app, ella, id), 403);
    expect(ok(await approve(app, marco, id)).status).toBe('DISBURSED');
  });

  it('B2: maker prepares, checker approves: one account, one schedule, one disbursement', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    const [marcoId, ellaId] = [(await staffUser(db, 'marco.bautista')).id, (await staffUser(db, 'ella.reyes')).id];
    const body = ok(await approve(app, ella, id));
    expect(body.status).toBe('DISBURSED');
    expect(body.loanAccount).toMatchObject({
      accountNumber: expect.stringMatching(/^SIM-PL-[0-9A-F]{10}$/),
      principalCentavos: 15_000_000,
      interestCentavos: 4_320_000,
      totalCentavos: 19_320_000,
      monthlyRateBp: 120,
      tenorMonths: 24,
      simulated: true,
    });
    expect(body.loanAccount.schedule).toHaveLength(24);
    for (const r of body.loanAccount.schedule) expect(r.totalCentavos).toBe(805_000);
    expect(body.disbursement).toMatchObject({ reference: expect.stringMatching(/^SIM-DSB-/), amountCentavos: 15_000_000, simulated: true });
    expect(body.booking).toMatchObject({ preparedBy: { id: marcoId }, check: { checkedBy: { id: ellaId }, outcome: 'APPROVED', reason: null } });
    expect(body.history.slice(-2)).toMatchObject([
      { action: 'LOAN_BOOKED', fromStatus: 'PENDING_BOOKING_CHECK', toStatus: 'BOOKED', actor: { id: ellaId } },
      { action: 'LOAN_DISBURSED', fromStatus: 'BOOKED', toStatus: 'DISBURSED', actor: { id: ellaId } },
    ]);
    for (const t of ['loan_account', 'disbursement']) expect(await countRows(db, t, id)).toBe(1);
  });

  it('B3: the schedule total equals principal plus interest to the centavo', async () => {
    const id = await signedCase(app, paolo, { maker: marco, pesos: 100_001, tenorMonths: 7 });
    const acct = ok(await approve(app, ella, id)).loanAccount;
    expect(acct).toMatchObject({ principalCentavos: 10_000_100, interestCentavos: 840_008, totalCentavos: 10_840_108, monthlyRateBp: 120 });
    for (const r of acct.schedule.slice(0, 6)) expect(r).toMatchObject({ principalCentavos: 1_428_585, interestCentavos: 120_001, totalCentavos: 1_548_586 });
    expect(acct.schedule[6]).toMatchObject({ principalCentavos: 1_428_590, interestCentavos: 120_002, totalCentavos: 1_548_592 });
    const sum = (k: string) => acct.schedule.reduce((a: number, r: Record<string, number>) => a + r[k], 0);
    expect([sum('principalCentavos'), sum('interestCentavos'), sum('totalCentavos')]).toEqual([10_000_100, 840_008, 10_840_108]);
  });

  it('B5: status, decision, offer, account, schedule and disbursement agree', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    ok(await approve(app, ella, id));
    const c = ok(await readCase(app, marco, id));
    expect(c.status).toBe('DISBURSED');
    expect(c.decision).toMatchObject({ outcome: 'AUTO_APPROVED', grade: 'A' });
    expect([c.offer.amountCentavos, c.loanAccount.principalCentavos, c.disbursement.amountCentavos]).toEqual([15_000_000, 15_000_000, 15_000_000]);
    expect(c.offer.interestCentavos).toBe(c.loanAccount.interestCentavos);
    expect(c.loanAccount.monthlyRateBp).toBe(c.offer.monthlyRateBp);
    const sum = (k: string) => c.loanAccount.schedule.reduce((a: number, r: Record<string, number>) => a + r[k], 0);
    expect(sum('principalCentavos')).toBe(c.loanAccount.principalCentavos);
    expect(sum('interestCentavos')).toBe(c.loanAccount.interestCentavos);
    expect(sum('totalCentavos')).toBe(c.loanAccount.totalCentavos);
  });

  it('B4: a repeated approval returns the same account', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    const first = ok(await approve(app, ella, id));
    const historyBefore = await historyActions(db, id);
    const again = ok(await approve(app, ella, id));
    const retried = ok(await retryBooking(app, ella, id));
    for (const b of [again, retried]) {
      expect(b.loanAccount.accountNumber).toBe(first.loanAccount.accountNumber);
      expect(b.disbursement.reference).toBe(first.disbursement.reference);
    }
    for (const t of ['loan_account', 'disbursement']) expect(await countRows(db, t, id)).toBe(1);
    const [{ n }] = (await db.query('SELECT count(*)::int AS n FROM loan_schedule_row r JOIN loan_account a ON a.id = r.loan_account_id WHERE a.case_id = $1', [id])) as { n: number }[];
    expect(n).toBe(24);
    expect(await historyActions(db, id)).toEqual(historyBefore);
  });

  it('B4: a double-clicked approval books once', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    const [a, b] = await Promise.all([approve(app, ella, id), approve(app, ella, id)]);
    const [ba, bb] = [ok(a), ok(b)];
    expect(ba.loanAccount.accountNumber).toBe(bb.loanAccount.accountNumber);
    expect(ba.status).toBe('DISBURSED');
    for (const t of ['loan_account', 'disbursement']) expect(await countRows(db, t, id)).toBe(1);
    expect(core.recordFor(`book-${id}`)?.accountNumber).toBe(ba.loanAccount.accountNumber);
    expect(disb.recordFor(`disburse-${id}`)?.reference).toBe(ba.disbursement.reference);
    const kinds = (await attempts(id)).map((x) => x.kind);
    expect(kinds).toEqual(['BOOKING', 'DISBURSEMENT']);
    const actions = await historyActions(db, id);
    expect(actions.filter((x) => x === 'LOAN_BOOKED')).toHaveLength(1);
    expect(actions.filter((x) => x === 'LOAN_DISBURSED')).toHaveLength(1);
  });

  it('B4: a booked case without a disbursement is disbursed once, never booked again', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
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
    expect(await countRows(db, 'disbursement', id)).toBe(0);
    const account = ok(await readCase(app, marco, id)).loanAccount.accountNumber;

    expectProblem(await approve(app, marco, id), 403);
    expect(await caseStatus(db, id)).toBe('BOOKED');
    const approved = ok(await approve(app, ella, id));
    expect(approved.status).toBe('DISBURSED');
    expect(approved.loanAccount.accountNumber).toBe(account);
    const retried = ok(await retryBooking(app, ella, id));
    expect(retried.disbursement.reference).toBe(approved.disbursement.reference);
    expect(await countRows(db, 'disbursement', id)).toBe(1);
    expect((await attempts(id)).filter((x) => x.kind === 'BOOKING')).toHaveLength(1); // the core was asked once
  });

  it('B7: approving outside Pending booking check is a conflict', async () => {
    const signed = await signedCase(app, paolo);
    const failed = await insertCaseInStatus(db, 'BOOKING_FAILED', (await staffUser(db, 'paolo.tan')).id);
    for (const [id, status] of [[signed, 'SIGNED'], [failed, 'BOOKING_FAILED']]) {
      expectProblem(await approve(app, ella, id), 409);
      expect(await caseStatus(db, id)).toBe(status);
    }
    expect(await countRows(db, 'booking_check', signed)).toBe(0);
  });

  it('X2: a core timeout moves the case to Booking failed', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    const ellaId = (await staffUser(db, 'ella.reyes')).id;
    const body = ok(await withFault('core', 'timeout', () => approve(app, ella, id)));
    expect(body.status).toBe('BOOKING_FAILED');
    expect(body.loanAccount).toBeNull();
    expect(body.disbursement).toBeNull();
    expect(body.bookingAttempts.at(-1)).toMatchObject({ kind: 'BOOKING', outcome: 'FAILED', failureReason: 'timeout', idempotencyKey: `book-${id}` });
    expect(body.history.at(-1)).toMatchObject({ action: 'BOOKING_FAILED', fromStatus: 'PENDING_BOOKING_CHECK', toStatus: 'BOOKING_FAILED', actor: { id: ellaId } });
    const queue = await request(app.getHttpServer()).get('/queues/bookings').set('Cookie', ella).expect(200);
    expect(queue.body.items.find((i: { id: string }) => i.id === id)).toMatchObject({ stage: 'EXCEPTION', status: 'BOOKING_FAILED' });
  });

  it('X2: an unusable core reply is a failure, not a booking', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    const body = ok(await withFault('core', 'malformed', () => approve(app, ella, id)));
    expect(body.status).toBe('BOOKING_FAILED');
    expect(body.bookingAttempts.at(-1)).toMatchObject({ outcome: 'FAILED', failureReason: 'malformed' });
    expect(await countRows(db, 'loan_account', id)).toBe(0);
  });

  it('X2: a retry after a core timeout creates exactly one account', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    ok(await withFault('core', 'timeout', () => approve(app, ella, id)));
    const held = core.recordFor(`book-${id}`);
    expect(held).toBeDefined(); // the core created it before the reply was lost (A-34)
    const body = ok(await retryBooking(app, marco, id));
    expect(body.status).toBe('DISBURSED');
    expect(body.loanAccount.accountNumber).toBe(held!.accountNumber);
    expect(await countRows(db, 'loan_account', id)).toBe(1);
    expect(core.recordFor(`book-${id}`)).toBe(held);
    const booking = body.bookingAttempts.filter((x: { kind: string }) => x.kind === 'BOOKING');
    expect(booking.map((x: Record<string, unknown>) => [x.outcome, x.idempotencyKey])).toEqual([
      ['FAILED', `book-${id}`],
      ['SUCCEEDED', `book-${id}`],
    ]);
  });

  it('X2: a retry while the core is still down keeps the case in the exception queue', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    ok(await withFault('core', 'outage', () => approve(app, ella, id)));
    const historyBefore = await historyActions(db, id);
    const body = ok(await withFault('core', 'outage', () => retryBooking(app, ella, id)));
    expect(body.status).toBe('BOOKING_FAILED');
    expect(body.bookingAttempts.map((x: Record<string, unknown>) => [x.outcome, x.failureReason])).toEqual([
      ['FAILED', 'outage'],
      ['FAILED', 'outage'],
    ]);
    expect(await historyActions(db, id)).toEqual(historyBefore);
    expect(body.loanAccount).toBeNull();
    expect(core.recordFor(`book-${id}`)).toBeUndefined();
  });

  it('B7: retrying a booking that has not failed is a conflict', async () => {
    const signed = await signedCase(app, paolo);
    const pending = await signedCase(app, paolo, { maker: marco });
    for (const [id, status] of [[signed, 'SIGNED'], [pending, 'PENDING_BOOKING_CHECK']]) {
      expectProblem(await retryBooking(app, ella, id), 409);
      expect(await caseStatus(db, id)).toBe(status);
    }
  });

  it('X2: a disbursement timeout and retry disburse exactly once', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    const failed = ok(await withFault('disbursement', 'timeout', () => approve(app, ella, id)));
    expect(failed.status).toBe('DISBURSEMENT_FAILED');
    expect(failed.loanAccount).not.toBeNull();
    expect(failed.disbursement).toBeNull();
    expect(failed.history.at(-1)).toMatchObject({ action: 'DISBURSEMENT_FAILED', fromStatus: 'BOOKED', toStatus: 'DISBURSEMENT_FAILED' });
    const attemptsBefore = failed.bookingAttempts.length;
    const repeat = ok(await approve(app, ella, id));
    expect(repeat.status).toBe('DISBURSEMENT_FAILED');
    expect(repeat.bookingAttempts).toHaveLength(attemptsBefore);
    const held = disb.recordFor(`disburse-${id}`);
    expect(held).toBeDefined();
    const done = ok(await retryDisbursement(app, marco, id));
    expect(done.status).toBe('DISBURSED');
    expect(done.disbursement.reference).toBe(held!.reference);
    expect(done.history.at(-1)).toMatchObject({ action: 'LOAN_DISBURSED', fromStatus: 'DISBURSEMENT_FAILED', toStatus: 'DISBURSED' });
    expect(await countRows(db, 'disbursement', id)).toBe(1);
    expect(await countRows(db, 'loan_account', id)).toBe(1);
    expect(ok(await retryDisbursement(app, marco, id)).disbursement.reference).toBe(held!.reference); // DISBURSED: 200, unchanged
  });

  it('B7: retrying disbursement before booking is a conflict', async () => {
    const pending = await signedCase(app, paolo, { maker: marco });
    expectProblem(await retryDisbursement(app, ella, pending), 409);
    expect(await caseStatus(db, pending)).toBe('PENDING_BOOKING_CHECK');
  });

  it('B6: attempts trace a failure and its retry', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    const failedRes = await withFault('core', 'timeout', () => approve(app, ella, id));
    const retryRes = await retryBooking(app, marco, id);
    const [ellaId, marcoId] = [(await staffUser(db, 'ella.reyes')).id, (await staffUser(db, 'marco.bautista')).id];
    expect(ok(retryRes).bookingAttempts).toMatchObject([
      { kind: 'BOOKING', outcome: 'FAILED', failureReason: 'timeout', idempotencyKey: `book-${id}`, actor: { id: ellaId, role: 'LOAN_OPERATIONS' }, requestId: failedRes.headers['x-request-id'] },
      { kind: 'BOOKING', outcome: 'SUCCEEDED', failureReason: null, idempotencyKey: `book-${id}`, actor: { id: marcoId }, requestId: retryRes.headers['x-request-id'] },
      { kind: 'DISBURSEMENT', outcome: 'SUCCEEDED', idempotencyKey: `disburse-${id}`, actor: { id: marcoId }, requestId: retryRes.headers['x-request-id'] },
    ]);
  });

  it('B6: booking records cannot be changed or removed', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    ok(await withFault('core', 'timeout', () => approve(app, ella, id)));
    ok(await retryBooking(app, marco, id));
    const [{ id: accountId }] = (await db.query('SELECT id FROM loan_account WHERE case_id = $1', [id])) as { id: string }[];
    const tables: [string, string, unknown][] = [
      ['booking_preparation', 'case_id = $1', id],
      ['booking_check', 'case_id = $1', id],
      ['loan_account', 'case_id = $1', id],
      ['loan_schedule_row', 'loan_account_id = $1', accountId],
      ['disbursement', 'case_id = $1', id],
      ['booking_attempt', 'case_id = $1', id],
    ];
    for (const [table, where, value] of tables) {
      const [{ n: before }] = (await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`, [value])) as { n: number }[];
      expect(before).toBeGreaterThan(0);
      const set = table === 'loan_schedule_row' ? 'due_date = due_date' : 'request_id = request_id';
      await expect(db.query(`UPDATE ${table} SET ${set} WHERE ${where}`, [value])).rejects.toThrow(`${table} is append-only`);
      await expect(db.query(`DELETE FROM ${table} WHERE ${where}`, [value])).rejects.toThrow(`${table} is append-only`);
      await expect(db.query(`TRUNCATE ${table} CASCADE`)).rejects.toThrow(/\w+ is append-only/);
      const [{ n: after }] = (await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`, [value])) as { n: number }[];
      expect(after).toBe(before);
    }
  });

  it('P4: booking actions refuse non-JSON and extra fields', async () => {
    const id = await signedCase(app, paolo, { maker: marco });
    const form = await request(app.getHttpServer()).post(`/cases/${id}/booking/approval`).set('Cookie', ella).type('form').send({ a: '1' });
    expectProblem(form, 415);
    const extra = await request(app.getHttpServer()).post(`/cases/${id}/booking/approval`).set('Cookie', ella).send({ accountNumber: 'SIM-PL-X' });
    expectProblem(extra, 400);
    expect(await caseStatus(db, id)).toBe('PENDING_BOOKING_CHECK');
    expect(await countRows(db, 'booking_attempt', id)).toBe(0);
  });

  it('R3: an approver or loan officer cannot use the booking API', async () => {
    const signed = await signedCase(app, paolo);
    const pending = await signedCase(app, paolo, { maker: marco });
    const rina = await cookieFor(app, 'rina.aquino');
    const calls = [
      () => prepare(app, rina, signed),
      () => approve(app, rina, pending),
      () => reject(app, rina, pending, 'No'),
      () => retryBooking(app, rina, pending),
      () => retryDisbursement(app, rina, pending),
      () => prepare(app, paolo, signed),
      () => approve(app, paolo, pending),
    ];
    for (const call of calls) {
      const res = await call();
      expectProblem(res, 403);
      expect(res.body.detail).toBe('Your role does not allow this action.');
    }
    expect(await caseStatus(db, signed)).toBe('SIGNED');
    expect(await caseStatus(db, pending)).toBe('PENDING_BOOKING_CHECK');
  });
});

describe('booking an approved referral', () => {
  withTimeout('200');
  let app: INestApplication;
  let paolo: string;
  let rina: string;
  let marco: string;
  let ella: string;
  beforeAll(async () => {
    await resetTestDatabase();
    app = await createTestApp();
    [paolo, rina, marco, ella] = await Promise.all(['paolo.tan', 'rina.aquino', 'marco.bautista', 'ella.reyes'].map((u) => cookieFor(app, u)));
  });
  afterAll(async () => {
    await app.close();
  });

  it('B1: an approved referral passes the decision item', async () => {
    const id = await approvedJoelCounter(app, paolo, rina);
    ok(await accept(app, paolo, id));
    const c = ok(await readCase(app, marco, id));
    expect(c.bookingChecklist.map((i: { key: string; passed: boolean }) => [i.key, i.passed])).toEqual([
      ['decisionComplete', true],
      ['offerAccepted', true],
      ['documentsSigned', true],
    ]);
    expect(ok(await prepare(app, marco, id)).status).toBe('PENDING_BOOKING_CHECK');
  });

  it("B3: Joel's counter-offer schedule reconciles to the centavo", async () => {
    const id = await approvedJoelCounter(app, paolo, rina);
    ok(await accept(app, paolo, id));
    ok(await prepare(app, marco, id));
    const c = ok(await approve(app, ella, id));
    expect(c.status).toBe('DISBURSED');
    const a = c.loanAccount;
    expect([a.principalCentavos, a.interestCentavos, a.totalCentavos, a.monthlyRateBp, a.tenorMonths]).toEqual([12_000_000, 6_912_000, 18_912_000, 160, 36]);
    expect(a.schedule).toHaveLength(36);
    for (const row of a.schedule.slice(0, 35)) expect(row.totalCentavos).toBe(525_333);
    expect(a.schedule[35].totalCentavos).toBe(525_345);
    const sum = (k: string) => a.schedule.reduce((n: number, r: Record<string, number>) => n + r[k], 0);
    expect([sum('principalCentavos'), sum('interestCentavos'), sum('totalCentavos')]).toEqual([12_000_000, 6_912_000, 18_912_000]);
    expect(c.disbursement.amountCentavos).toBe(12_000_000);
    expect(await countRows(db, 'disbursement', id)).toBe(1);
  });
});
