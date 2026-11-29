import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { type DataSource, EntityManager } from 'typeorm';
import { CaseDecisionService } from '../src/cases/case-decision.service';
import { CaseHistoryEntry } from '../src/cases/case-history-entry.entity';
import { DecisionRecord } from '../src/decision/decision-record.entity';
import { ok, post, readCase, setFault, submitCase, submitMaria, withTimeout } from './booking';
import { caseHistory, caseStatus, insertCaseInStatus, staffUser } from './cases';
import { openTestDataSource, resetTestDatabase } from './db';
import { cookieFor, createTestApp, expectProblem } from './helpers';
import { JOEL_COUNTER, recommend } from './referrals';

/** credit-decision "An outage referral can be decided again" and "A case shows its replay check and earlier decisions" (X3, D8). */

let db: DataSource;
let app: INestApplication;
let paolo: string;
let admin: string;

const rerun = (cookie: string, id: string) => post(app, cookie, `/cases/${id}/decision/rerun`);
const records = (caseId: string) => db.getRepository(DecisionRecord).find({ where: { caseId }, order: { decidedAt: 'ASC', id: 'ASC' } });
const reasonCodes = (c: Record<string, any>) => (c.decision.reasons as { code: string }[]).map((r) => r.code);

/** A case submitted while `provider` was in `fault`, with the provider set back afterwards to `after`. */
async function outageCase(provider: string, fault: string, submit: () => Promise<Record<string, any>>, after = 'none'): Promise<Record<string, any>> {
  await setFault(app, admin, provider, fault);
  try {
    return await submit();
  } finally {
    await setFault(app, admin, provider, after);
  }
}
const mariaOutage = (after = 'none') => outageCase('bureau', 'outage', () => submitMaria(app, paolo), after);

/** Everything a refused rerun must leave alone. */
async function snapshot(id: string) {
  return { status: await caseStatus(db, id), history: await caseHistory(db, id), records: (await records(id)).map((r) => r.id) };
}

withTimeout('300');

beforeAll(async () => {
  await resetTestDatabase();
  db = await openTestDataSource();
  app = await createTestApp();
  paolo = await cookieFor(app, 'paolo.tan');
  admin = await cookieFor(app, 'test.admin');
});

afterAll(async () => {
  await app.close();
  await db.destroy();
});

afterEach(async () => {
  for (const name of ['bureau', 'kyc-aml', 'core']) await setFault(app, admin, name, 'none');
});

describe('deciding an outage referral again', () => {
  it('X3: deciding again after the bureau is back approves', async () => {
    const first = await mariaOutage();
    expect(first.status).toBe('REFERRED');
    expect(reasonCodes(first)).toEqual(['BUREAU_UNAVAILABLE']);
    expect(first.referral.canDecideAgain).toBe(true);
    const paoloId = (await staffUser(db, 'paolo.tan')).id;

    const c = ok(await rerun(paolo, first.id as string));
    expect(c.status).toBe('APPROVED');
    expect(c.decision).toMatchObject({ outcome: 'AUTO_APPROVED', score: 746, grade: 'A', replay: { identical: true } });

    const recs = await records(first.id as string);
    expect(recs).toHaveLength(2);
    expect(recs[0]).toMatchObject({ outcome: 'REFERRED', reasonCodes: ['BUREAU_UNAVAILABLE'], score: null });
    expect(c.history.at(-1)).toMatchObject({ action: 'DECISION_RERUN_AUTO_APPROVED', fromStatus: 'REFERRED', toStatus: 'APPROVED', actor: { id: paoloId } });

    expect(c.earlierDecisions).toEqual([
      expect.objectContaining({ outcome: 'REFERRED', reasons: [expect.objectContaining({ code: 'BUREAU_UNAVAILABLE' })] }),
    ]);
    expect(c.referral).toBeNull();
    const queue = await request(app.getHttpServer()).get('/queues/referrals').set('Cookie', paolo).expect(200);
    expect((queue.body.items as { id: string }[]).map((i) => i.id)).not.toContain(first.id);
    expect(c.offer).toMatchObject({ amountCentavos: 15_000_000, tenorMonths: 24, monthlyRateBp: 120 });
  });

  it('X3: a provider that is still down refers again', async () => {
    const first = await mariaOutage('outage');
    const c = ok(await rerun(paolo, first.id as string));
    expect(c.status).toBe('REFERRED');
    expect(reasonCodes(c)).toEqual(['BUREAU_UNAVAILABLE']);
    expect(await records(first.id as string)).toHaveLength(2);
    expect(c.history.at(-1)).toMatchObject({ action: 'DECISION_RERUN_REFERRED', fromStatus: 'REFERRED', toStatus: 'REFERRED' });
    expect(c.referral.canDecideAgain).toBe(true);
  });

  it('X3: a knockout found on the new answers declines', async () => {
    const first = await outageCase('kyc-aml', 'timeout', () => submitCase(app, paolo, 'Ramon Cruz', 50_000, 12, 60_000));
    expect(first.status).toBe('REFERRED');
    expect(reasonCodes(first)).toContain('AML_UNAVAILABLE');
    const c = ok(await rerun(paolo, first.id as string));
    expect(c.status).toBe('AUTO_DECLINED');
    expect(c.decision).toMatchObject({ score: null });
    expect(reasonCodes(c)).toEqual(['SANCTIONS_MATCH']);
    expect(c.history.at(-1)).toMatchObject({ action: 'DECISION_RERUN_AUTO_DECLINED', fromStatus: 'REFERRED', toStatus: 'AUTO_DECLINED' });
  });

  it('X3: a score below 600 found on the new answers declines', async () => {
    const first = await outageCase('bureau', 'outage', () => submitCase(app, paolo, 'Bea Flores', 50_000, 12, 30_000));
    expect(first.status).toBe('REFERRED');
    const c = ok(await rerun(paolo, first.id as string));
    expect(c.status).toBe('AUTO_DECLINED');
    expect(c.decision).toMatchObject({ score: 530, grade: 'E' });
    expect(reasonCodes(c)).toEqual(['SCORE_BELOW_THRESHOLD', 'HIGH_DTI', 'RECENT_MISSED_PAYMENT']);
  });

  it('X3: a normal referral found on the new answers goes to review', async () => {
    const first = await outageCase('bureau', 'outage', () => submitCase(app, paolo, 'Joel Reyes', 200_000, 36, 45_000));
    const c = ok(await rerun(paolo, first.id as string));
    expect(c.status).toBe('REFERRED');
    expect(c.decision).toMatchObject({ score: 612, grade: 'C' });
    expect(reasonCodes(c)).toEqual(['SCORE_GREY_ZONE', 'THIN_FILE']);
    expect(c.referral).toMatchObject({ canDecideAgain: false, approvableGrade: true });
    expect(ok(await recommend(app, paolo, first.id as string, JOEL_COUNTER)).status).toBe('PENDING_APPROVAL');
  });

  it('B7: deciding again outside an unrecommended outage referral is a conflict', async () => {
    const joel = await submitCase(app, paolo, 'Joel Reyes', 200_000, 36, 45_000);
    const recommended = await mariaOutage();
    ok(await recommend(app, paolo, recommended.id as string, { kind: 'DECLINE', overrideReasonCode: 'OTHER', rationale: 'Bureau unavailable' }));
    const approved = await submitMaria(app, paolo);
    const submitted = await insertCaseInStatus(db, 'SUBMITTED', (await staffUser(db, 'paolo.tan')).id);

    for (const id of [joel.id as string, recommended.id as string, approved.id as string, submitted]) {
      const before = await snapshot(id);
      const res = await rerun(paolo, id);
      expectProblem(res, 409);
      expect(res.body.title).toBe('Conflict');
      expect(await snapshot(id)).toEqual(before);
    }
  });

  it('R4: only the creating officer can decide a case again', async () => {
    const first = await mariaOutage();
    const before = await snapshot(first.id as string);
    const andrea = await rerun(await cookieFor(app, 'andrea.lim'), first.id as string);
    expectProblem(andrea, 404);
    expect(andrea.body.detail).toBe('Case not found.');
    for (const user of ['rina.aquino', 'marco.bautista', 'test.admin']) expectProblem(await rerun(await cookieFor(app, user), first.id as string), 403);
    expect(await snapshot(first.id as string)).toEqual(before);
  });

  it('B7: two attempts to decide again at once apply once', async () => {
    const first = await mariaOutage();
    const [a, b] = await Promise.all([rerun(paolo, first.id as string), rerun(paolo, first.id as string)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect((a.status === 200 ? a : b).body.status).toBe('APPROVED');
    expect(await records(first.id as string)).toHaveLength(2);
    expect((await caseHistory(db, first.id as string)).filter((h) => h.action === 'DECISION_RERUN_AUTO_APPROVED')).toHaveLength(1);
  });

  it('B7: two attempts to decide again while the provider is still down apply once', async () => {
    const first = await mariaOutage('outage');
    const [a, b] = await Promise.all([rerun(paolo, first.id as string), rerun(paolo, first.id as string)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect((a.status === 200 ? a : b).body.status).toBe('REFERRED');
    expect(await records(first.id as string)).toHaveLength(2);
    expect((await caseHistory(db, first.id as string)).filter((h) => h.action === 'DECISION_RERUN_REFERRED')).toHaveLength(1);
  });

  it('B6: a rerun whose history entry fails changes nothing', async () => {
    const first = await mariaOutage();
    const paoloUser = await staffUser(db, 'paolo.tan');
    const before = await snapshot(first.id as string);
    const original = EntityManager.prototype.insert;
    const spy = jest.spyOn(EntityManager.prototype, 'insert').mockImplementation(function (this: EntityManager, target: unknown, ...rest: unknown[]) {
      if (target === CaseHistoryEntry) return Promise.reject(new Error('history entry could not be stored'));
      return (original as (...a: unknown[]) => ReturnType<EntityManager['insert']>).call(this, target, ...rest);
    } as EntityManager['insert']);
    try {
      await expect(app.get(CaseDecisionService).redecide(first.id as string, paoloUser, 'req-rerun-history-fails')).rejects.toThrow(
        'history entry could not be stored',
      );
    } finally {
      spy.mockRestore();
    }
    expect(await snapshot(first.id as string)).toEqual(before);
    expect(before.records).toHaveLength(1);
  });

  it('X3: the referral part says when a case can be decided again', async () => {
    const eligible = await mariaOutage();
    const recommended = await mariaOutage();
    ok(await recommend(app, paolo, recommended.id as string, { kind: 'DECLINE', overrideReasonCode: 'OTHER', rationale: 'Bureau unavailable' }));
    const joel = await submitCase(app, paolo, 'Joel Reyes', 200_000, 36, 45_000);
    const flag = async (id: string) => ok(await readCase(app, paolo, id)).referral.canDecideAgain;
    expect(await flag(eligible.id as string)).toBe(true);
    expect(await flag(recommended.id as string)).toBe(false);
    expect(await flag(joel.id as string)).toBe(false);
  });
});

describe('replay check and earlier decisions', () => {
  it('D8: the case shows an identical replay', async () => {
    for (const c of [await submitMaria(app, paolo), await submitCase(app, paolo, 'Joel Reyes', 200_000, 36, 45_000)]) {
      const read = ok(await readCase(app, paolo, c.id as string));
      expect(read.decision.replay).toEqual({ identical: true });
      expect(read.earlierDecisions).toEqual([]);
    }
  });

  it('D8: a decided-again case lists its earlier decision', async () => {
    const first = await mariaOutage();
    ok(await rerun(paolo, first.id as string));
    const c = ok(await readCase(app, paolo, first.id as string));
    expect(c.decision).toMatchObject({ outcome: 'AUTO_APPROVED', replay: { identical: true } });
    expect(c.earlierDecisions).toHaveLength(1);
    expect(c.earlierDecisions[0]).toMatchObject({
      outcome: 'REFERRED',
      reasons: [{ code: 'BUREAU_UNAVAILABLE', label: expect.any(String) }],
      rulesetVersion: 'ruleset-v1',
      scorecardVersion: 'scorecard-v1',
      decidedAt: expect.any(String),
    });
  });
});
