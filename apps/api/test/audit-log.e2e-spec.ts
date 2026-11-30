import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { readCase, ok, submitCase } from './booking';
import { caseCounts } from './cases';
import { openTestDataSource, resetTestDatabase } from './db';
import { cookieFor, createTestApp, expectProblem } from './helpers';
import { approvedJoelCounter, errorFields } from './referrals';

/** The cross-case audit log (audit-log spec): the testing account only, read-only, newest first. */

type Entry = {
  id: string;
  caseId: string;
  caseReference: string;
  actor: { id: string; displayName: string; role: string };
  action: string;
  fromStatus: string | null;
  toStatus: string;
  occurredAt: string;
  requestId: string;
};

beforeAll(async () => {
  await resetTestDatabase();
});

describe('audit log', () => {
  let app: INestApplication;
  let admin: string;
  let paolo: string;
  let rina: string;
  let andreaCase: string;
  let paoloCase: string;
  let approved: string;

  beforeAll(async () => {
    app = await createTestApp();
    [admin, paolo, rina] = await Promise.all([cookieFor(app, 'test.admin'), cookieFor(app, 'paolo.tan'), cookieFor(app, 'rina.aquino')]);
    const andrea = await cookieFor(app, 'andrea.lim');
    paoloCase = (await submitCase(app, paolo, 'Maria Santos', 150_000, 24, 85_000)).id as string;
    andreaCase = (await submitCase(app, andrea, 'Bea Flores', 50_000, 12, 30_000)).id as string;
    approved = await approvedJoelCounter(app, paolo, rina);
  });
  afterAll(async () => {
    await app.close();
  });

  const log = (cookie: string, query = '') => request(app.getHttpServer()).get(`/audit-log${query}`).set('Cookie', cookie);
  const items = async (query = '') => {
    const res = await log(admin, query);
    expect(res.status).toBe(200);
    return res.body as { items: Entry[]; nextBefore: string | null };
  };

  it("B6: the audit log lists every case's history, newest first", async () => {
    const { items: entries } = await items();
    const ids = entries.map((e) => BigInt(e.id));
    expect(ids).toEqual([...ids].sort((a, b) => (a > b ? -1 : a < b ? 1 : 0)));
    for (const id of [paoloCase, andreaCase, approved]) expect(entries.some((e) => e.caseId === id)).toBe(true);
    const approval = entries.find((e) => e.caseId === approved && e.action === 'REFERRAL_APPROVED');
    expect(approval).toMatchObject({ actor: { displayName: 'Rina Aquino', role: 'APPROVER' }, fromStatus: 'PENDING_APPROVAL', toStatus: 'APPROVED' });
    const approvedCase = ok(await readCase(app, admin, approved));
    expect(approval!.caseReference).toBe(approvedCase.reference);
    const historyEntry = (approvedCase.history as { action: string; requestId: string }[]).find((h) => h.action === 'REFERRAL_APPROVED');
    expect(approval!.requestId).toBe(historyEntry!.requestId);
    expect(Number.isNaN(Date.parse(approval!.occurredAt))).toBe(false);
  });

  it("B6: the audit log matches the case's own history", async () => {
    const c = ok(await readCase(app, admin, approved));
    const { items: entries } = await items(`?caseReference=${c.reference}`);
    const history = (c.history as { action: string; fromStatus: string | null; toStatus: string; actor: { id: string }; occurredAt: string; requestId: string }[]).slice().reverse();
    expect(entries.map((e) => [e.action, e.fromStatus, e.toStatus, e.actor.id, e.occurredAt, e.requestId])).toEqual(
      history.map((h) => [h.action, h.fromStatus, h.toStatus, h.actor.id, h.occurredAt, h.requestId]),
    );
    expect(new Set(entries.map((e) => e.caseReference))).toEqual(new Set([c.reference]));
  });

  it('R6: staff roles are refused the audit log', async () => {
    for (const username of ['paolo.tan', 'rina.aquino', 'marco.bautista']) {
      const res = await log(await cookieFor(app, username));
      expectProblem(res, 403);
      expect(res.body.items).toBeUndefined();
    }
  });

  it('R6: the audit log needs a session', async () => {
    expectProblem(await request(app.getHttpServer()).get('/audit-log'), 401);
  });

  it('B6: filters narrow the log', async () => {
    const byRina = await items('?actor=rina.aquino');
    expect(byRina.items.length).toBeGreaterThan(0);
    expect(byRina.items.every((e) => e.actor.displayName === 'Rina Aquino')).toBe(true);
    const approvals = await items('?action=REFERRAL_APPROVED');
    expect(approvals.items.length).toBeGreaterThan(0);
    expect(approvals.items.every((e) => e.action === 'REFERRAL_APPROVED')).toBe(true);
    const reference = ok(await readCase(app, admin, andreaCase)).reference as string;
    const one = await items(`?caseReference=${reference}`);
    expect(one.items.length).toBeGreaterThan(0);
    expect(one.items.every((e) => e.caseId === andreaCase)).toBe(true);
    // Combined with AND: Rina never acted on Andrea's case.
    expect((await items(`?caseReference=${reference}&actor=rina.aquino`)).items).toEqual([]);
  });

  it('B6: paging walks the log without gaps or repeats', async () => {
    const all = (await items('?limit=100')).items.map((e) => e.id);
    expect(all.length).toBeGreaterThanOrEqual(5);
    const walked: string[] = [];
    let before: string | null = null;
    do {
      const page: { items: Entry[]; nextBefore: string | null } = await items(`?limit=2${before ? `&before=${before}` : ''}`);
      expect(page.items.length).toBeLessThanOrEqual(2);
      walked.push(...page.items.map((e) => e.id));
      before = page.nextBefore;
    } while (before);
    expect(walked).toEqual(all);
  });

  it('P4: an invalid filter is refused with a field error, never a 500', async () => {
    const cases: [string, string][] = [
      ['?limit=0', 'limit'],
      ['?limit=101', 'limit'],
      ['?before=abc', 'before'],
      ['?before=99999999999999999999', 'before'],
      [`?caseReference=PL-${'9'.repeat(30)}`, 'caseReference'],
      ['?foo=1', 'foo'],
      // Names of Object.prototype members are refused too (whitelisting alone let them through).
      ['?constructor=1', 'constructor'],
      ['?toString=1', 'toString'],
      ['?hasOwnProperty=1', 'hasOwnProperty'],
      ['?__proto__=1', '__proto__'],
    ];
    for (const [query, field] of cases) {
      const res = await log(admin, query);
      expectProblem(res, 400);
      expect(errorFields(res)).toEqual([field]);
    }
  });

  it('B6: a page holds at most 50 entries unless a limit is given', async () => {
    const ds = await openTestDataSource();
    try {
      // Top the history up past 50 entries with real submissions, then read without a limit.
      for (let i = 0; (await caseCounts(ds)).history <= 51; i++) {
        if (i > 40) throw new Error('Submissions stopped adding history entries.');
        await submitCase(app, paolo, 'Maria Santos', 150_000, 24, 85_000);
      }
    } finally {
      await ds.destroy();
    }
    const page = await items();
    expect(page.items).toHaveLength(50);
    expect(page.nextBefore).toBe(page.items[49].id);
  });

  it('B6: a filter that matches nothing is an empty page', async () => {
    expect(await items('?caseReference=PL-999999')).toEqual({ items: [], nextBefore: null });
  });

  it('B6: reading the audit log changes nothing', async () => {
    const ds = await openTestDataSource();
    try {
      const before = await caseCounts(ds);
      await items('?limit=100');
      await items('?actor=paolo.tan');
      expect(await caseCounts(ds)).toEqual(before);
    } finally {
      await ds.destroy();
    }
  });
});
