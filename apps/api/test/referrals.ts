import type { INestApplication } from '@nestjs/common';
import type { Response } from 'supertest';
import type { DataSource } from 'typeorm';
import { ok, post, submitCase, submitMaria } from './booking';

/** Shared e2e helpers for referral review (add-referral-approval). */

export const recommend = (app: INestApplication, cookie: string, id: string, body: object) => post(app, cookie, `/cases/${id}/referral/recommendation`, body);
export const approveReferral = (app: INestApplication, cookie: string, id: string) => post(app, cookie, `/cases/${id}/referral/approval`);
/** Declines with a reason code (A-72; `OTHER` unless a test names one) and the given reason, or none when it is undefined. */
export const declineReferral = (app: INestApplication, cookie: string, id: string, reason?: unknown, reasonCode: unknown = 'OTHER') =>
  post(app, cookie, `/cases/${id}/referral/decline`, reason === undefined ? { reasonCode } : { reasonCode, reason });

export const AS_REQUESTED = { kind: 'APPROVE_AS_REQUESTED' };
/** F2: Paolo counter-offers Joel ₱120,000 for 36 months. */
export const JOEL_COUNTER = {
  kind: 'COUNTER_OFFER',
  amountCentavos: 12_000_000,
  tenorMonths: 36,
  overrideReasonCode: 'THIN_FILE_REDUCE_EXPOSURE',
  rationale: 'Thin file: start with a smaller loan',
};
export const DECLINE_REC = { kind: 'DECLINE', overrideReasonCode: 'INCOME_NOT_SUFFICIENT', rationale: 'Income does not support the loan' };

/** Joel Reyes, ₱200,000 for 36 months: referred, 612, grade C, thin file (D4). */
export async function referredJoel(app: INestApplication, cookie: string): Promise<string> {
  const c = await submitCase(app, cookie, 'Joel Reyes', 200_000, 36, 45_000);
  if (c.status !== 'REFERRED') throw new Error(`Expected REFERRED, got ${c.status}`);
  return c.id;
}

/** Maria Santos, ₱400,000 for 24 months: referred only for the amount, 726, grade B (D6). */
export async function referredMaria400(app: INestApplication, cookie: string): Promise<string> {
  const c = await submitMaria(app, cookie, 400_000, 24);
  if (c.status !== 'REFERRED') throw new Error(`Expected REFERRED, got ${c.status}`);
  return c.id;
}

/** A referred case moved to PENDING_APPROVAL by the officer's recommendation through the API. */
export async function pendingApproval(app: INestApplication, officer: string, referred: Promise<string>, body: object = AS_REQUESTED): Promise<string> {
  const id = await referred;
  ok(await recommend(app, officer, id, body));
  return id;
}

/**
 * Test setup only (design D6): a recommendation stored directly by SQL on a
 * referred case, which is then moved to PENDING_APPROVAL by SQL, for states the
 * API refuses to create (a recommender who is an approver; approve-as-requested
 * on an ungraded case).
 */
export async function forceRecommendation(db: DataSource, caseId: string, recommendedBy: string): Promise<void> {
  await db.query(
    `INSERT INTO recommendation (case_id, kind, amount_centavos, tenor_months, recommended_by, request_id)
     SELECT id, 'APPROVE_AS_REQUESTED', amount_centavos, tenor_months, $2, 'req-test-setup' FROM loan_case WHERE id = $1`,
    [caseId, recommendedBy],
  );
  await db.query(`UPDATE loan_case SET status = 'PENDING_APPROVAL' WHERE id = $1`, [caseId]);
}

/** The `errors` fields of a 400 problem body. */
export function errorFields(res: Response): string[] {
  if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}: ${JSON.stringify(res.body)}`);
  return (res.body.errors as { field: string }[]).map((e) => e.field).sort();
}

/** F2 up to the approval: Joel's referral, Paolo's ₱120,000 / 36 counter-offer, approved by `approver`. */
export async function approvedJoelCounter(app: INestApplication, officer: string, approver: string): Promise<string> {
  const id = await pendingApproval(app, officer, referredJoel(app, officer), JOEL_COUNTER);
  ok(await approveReferral(app, approver, id));
  return id;
}

/** F2 rows: ₱120,000 over 36 months at 160 bp (docs/domain.md §8). */
export const JOEL_COUNTER_OFFER = {
  amountCentavos: 12_000_000,
  tenorMonths: 36,
  grade: 'C',
  monthlyRateBp: 160,
  interestCentavos: 6_912_000,
  totalRepayableCentavos: 18_912_000,
  // Estimated installments (add-audit-log-and-alerts, A-86): 35 × ₱5,253.33 + ₱5,253.45 = ₱189,120.00.
  monthlyInstallmentCentavos: 525_333,
  lastInstallmentCentavos: 525_345,
};
