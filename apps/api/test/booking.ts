import type { INestApplication } from '@nestjs/common';
import request, { type Response } from 'supertest';
import type { DataSource } from 'typeorm';
import { SEED_APPLICANTS } from '../src/database/seed/applicants';

/** Shared e2e helpers for offers and booking (add-booking). */

const ID = (name: string) => SEED_APPLICANTS.find((a) => a.fullName === name)!.id;
let keySeq = 0;

export const ALL_CHECKED = { checklist: { decisionComplete: true, offerAccepted: true, documentsSigned: true } };

/** Submits an application through the API (decided in the same request) and returns the case body. */
export async function submitCase(
  app: INestApplication,
  cookie: string,
  name: string,
  pesos: number,
  tenorMonths: number,
  incomePesos: number,
): Promise<{ id: string; status: string; [k: string]: unknown }> {
  const res = await request(app.getHttpServer())
    .post('/cases')
    .set('Cookie', cookie)
    .set('Idempotency-Key', `bk-${Date.now()}-${++keySeq}`)
    .send({ applicantId: ID(name), amountCentavos: pesos * 100, tenorMonths, declaredMonthlyIncomeCentavos: incomePesos * 100 });
  if (res.status !== 201) throw new Error(`Submit failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

/** Maria Santos, ₱150,000 for 24 months: auto-approved, grade A (F1). */
export const submitMaria = (app: INestApplication, cookie: string, pesos = 150_000, tenorMonths = 24) =>
  submitCase(app, cookie, 'Maria Santos', pesos, tenorMonths, 85_000);

export const post = (app: INestApplication, cookie: string, path: string, body: object = {}) =>
  request(app.getHttpServer()).post(path).set('Cookie', cookie).send(body);

export const accept = (app: INestApplication, cookie: string, id: string) => post(app, cookie, `/cases/${id}/offer/acceptance`);
export const declineOffer = (app: INestApplication, cookie: string, id: string) => post(app, cookie, `/cases/${id}/offer/decline`);
export const prepare = (app: INestApplication, cookie: string, id: string, body: object = ALL_CHECKED) => post(app, cookie, `/cases/${id}/booking`, body);
export const approve = (app: INestApplication, cookie: string, id: string) => post(app, cookie, `/cases/${id}/booking/approval`);
export const reject = (app: INestApplication, cookie: string, id: string, reason: unknown) =>
  post(app, cookie, `/cases/${id}/booking/rejection`, reason === undefined ? {} : { reason });
export const retryBooking = (app: INestApplication, cookie: string, id: string) => post(app, cookie, `/cases/${id}/booking/retry`);
export const retryDisbursement = (app: INestApplication, cookie: string, id: string) => post(app, cookie, `/cases/${id}/disbursement/retry`);

export async function readCase(app: INestApplication, cookie: string, id: string): Promise<Response> {
  return request(app.getHttpServer()).get(`/cases/${id}`).set('Cookie', cookie);
}

export async function setFault(app: INestApplication, cookie: string, name: string, fault: string): Promise<void> {
  await request(app.getHttpServer()).put(`/simulators/${name}`).set('Cookie', cookie).send({ fault }).expect(200);
}

/** Expects 200 and returns the body; throws with the body otherwise. */
export function ok(res: Response): Record<string, any> {
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
  return res.body;
}

/** A case submitted by `officer`, auto-approved, signed, and (if `maker` is given) prepared by `maker`. */
export async function signedCase(app: INestApplication, officer: string, opts: { maker?: string; pesos?: number; tenorMonths?: number } = {}): Promise<string> {
  const c = await submitMaria(app, officer, opts.pesos, opts.tenorMonths);
  if (c.status !== 'APPROVED') throw new Error(`Expected APPROVED, got ${c.status}`);
  ok(await accept(app, officer, c.id));
  if (opts.maker) ok(await prepare(app, opts.maker, c.id));
  return c.id;
}

export async function countRows(db: DataSource, table: string, caseId: string): Promise<number> {
  const [{ n }] = (await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE case_id = $1`, [caseId])) as { n: number }[];
  return n;
}

export async function historyActions(db: DataSource, caseId: string): Promise<string[]> {
  const rows = (await db.query('SELECT action FROM case_history WHERE case_id = $1 ORDER BY id', [caseId])) as { action: string }[];
  return rows.map((r) => r.action);
}

/** Runs the describe's apps with SIMULATOR_TIMEOUT_MS set (undefined = the 3 s default). */
export function withTimeout(ms: string | undefined): void {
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
