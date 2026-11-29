import { ConflictException, type INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CASE_STATUSES, type CaseStatus } from '../src/cases/case-status';
import { CASE_TRANSITIONS } from '../src/cases/case-transitions';
import { CaseTransitionService } from '../src/cases/case-transition.service';
import { caseHistory, caseStatus, insertCaseInStatus, staffUser } from './cases';
import { resetTestDatabase } from './db';
import { createTestApp } from './helpers';

/**
 * case-lifecycle spec, B6 and B7, tested through CaseTransitionService on the
 * real database (design D4): this slice has no HTTP endpoint that changes a
 * case's status. Cases are placed in each starting status by direct SQL.
 */
describe('case lifecycle (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let transitions: CaseTransitionService;
  let actor: { id: string; role: 'LOAN_OFFICER' | 'APPROVER' | 'LOAN_OPERATIONS' };

  beforeAll(async () => {
    await resetTestDatabase();
    app = await createTestApp();
    ds = app.get(DataSource);
    transitions = app.get(CaseTransitionService);
    actor = await staffUser(ds, 'paolo.tan');
  });

  afterAll(async () => {
    await app.close();
  });

  const apply = (caseId: string, to: CaseStatus, requestId = 'trace-transition-01') =>
    ds.transaction((m) => transitions.apply(m, { caseId, to, action: `TEST_${to}`, actor, requestId }));

  it('B7: every listed transition is allowed', async () => {
    const edges = CASE_STATUSES.flatMap((from) => CASE_TRANSITIONS[from].map((to) => [from, to] as const));
    expect(edges).toHaveLength(16);
    for (const [from, to] of edges) {
      const id = await insertCaseInStatus(ds, from, actor.id);
      await expect(apply(id, to, 'trace-edge-0001')).resolves.toBe(to);
      expect(await caseStatus(ds, id)).toBe(to);
      const history = await caseHistory(ds, id);
      expect(history).toHaveLength(1);
      expect(history[0]).toMatchObject({
        actor_id: actor.id,
        actor_role: 'LOAN_OFFICER',
        action: `TEST_${to}`,
        from_status: from,
        to_status: to,
        request_id: 'trace-edge-0001',
      });
    }
  });

  it('B7: an illegal transition is refused and changes nothing', async () => {
    const id = await insertCaseInStatus(ds, 'SUBMITTED', actor.id);
    for (const to of ['BOOKED', 'SIGNED', 'SUBMITTED'] as const) {
      const attempt = apply(id, to);
      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(`This case is SUBMITTED and cannot move to ${to}.`);
      expect(await caseStatus(ds, id)).toBe('SUBMITTED');
      expect(await caseHistory(ds, id)).toHaveLength(0);
    }
  });

  it('B7: a referred case moves to a decision only by deciding again', async () => {
    const id = await insertCaseInStatus(ds, 'REFERRED', actor.id);
    for (const to of ['APPROVED', 'AUTO_DECLINED', 'REFERRED', 'SIGNED', 'BOOKED'] as const) {
      const attempt = apply(id, to);
      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(`This case is REFERRED and cannot move to ${to}.`);
    }
    expect(await caseStatus(ds, id)).toBe('REFERRED');
    expect(await caseHistory(ds, id)).toHaveLength(0);
  });

  it('B7: deciding again moves a referred case along its own transitions', async () => {
    const moves = [
      ['DECISION_RERUN_AUTO_APPROVED', 'APPROVED'],
      ['DECISION_RERUN_AUTO_DECLINED', 'AUTO_DECLINED'],
      ['DECISION_RERUN_REFERRED', 'REFERRED'],
    ] as const;
    for (const [action, to] of moves) {
      const id = await insertCaseInStatus(ds, 'REFERRED', actor.id);
      await expect(ds.transaction((m) => transitions.apply(m, { caseId: id, to, action, actor, requestId: 'trace-rerun-edge' }))).resolves.toBe(to);
      expect(await caseStatus(ds, id)).toBe(to);
      expect(await caseHistory(ds, id)).toEqual([expect.objectContaining({ action, from_status: 'REFERRED', to_status: to })]);
    }
  });

  it('B7: an end status accepts no transition', async () => {
    for (const end of ['AUTO_DECLINED', 'DECLINED', 'OFFER_DECLINED', 'DISBURSED'] as const) {
      const id = await insertCaseInStatus(ds, end, actor.id);
      for (const to of CASE_STATUSES) {
        await expect(apply(id, to)).rejects.toBeInstanceOf(ConflictException);
      }
      expect(await caseStatus(ds, id)).toBe(end);
      expect(await caseHistory(ds, id)).toHaveLength(0);
    }
  });

  it('B7: concurrent transitions from the same status apply once', async () => {
    const id = await insertCaseInStatus(ds, 'SUBMITTED', actor.id);

    // Transaction 1 applies SUBMITTED -> REFERRED and stays open.
    const tx1 = ds.createQueryRunner();
    await tx1.connect();
    await tx1.startTransaction();
    try {
      await transitions.apply(tx1.manager, { caseId: id, to: 'REFERRED', action: 'TEST_REFERRED', actor, requestId: 'trace-concurrent-1' });

      // Transaction 2 tries SUBMITTED -> APPROVED and must wait on transaction 1's row lock.
      const tx2 = ds.transaction((m) =>
        transitions.apply(m, { caseId: id, to: 'APPROVED', action: 'TEST_APPROVED', actor, requestId: 'trace-concurrent-2' }),
      );
      const tx2Settled = tx2.then(
        () => 'resolved',
        (e: unknown) => e,
      );
      await waitForLockWait(ds);

      await tx1.commitTransaction();
      const outcome = await tx2Settled;
      expect(outcome).toBeInstanceOf(ConflictException);
      expect((outcome as Error).message).toBe('This case is REFERRED and cannot move to APPROVED.');
    } finally {
      if (tx1.isTransactionActive) await tx1.rollbackTransaction();
      await tx1.release();
    }

    expect(await caseStatus(ds, id)).toBe('REFERRED');
    const history = await caseHistory(ds, id);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ from_status: 'SUBMITTED', to_status: 'REFERRED', request_id: 'trace-concurrent-1' });
  });

  it('B6: a change whose history entry fails is rolled back', async () => {
    const id = await insertCaseInStatus(ds, 'SUBMITTED', actor.id);
    const notAStaffUser = { id: '00000000-0000-4000-8000-000000000000', role: 'LOAN_OFFICER' as const };
    await expect(
      ds.transaction((m) =>
        transitions.apply(m, { caseId: id, to: 'REFERRED', action: 'TEST_REFERRED', actor: notAStaffUser, requestId: 'trace-rollback-1' }),
      ),
    ).rejects.toThrow(/foreign key/i);
    expect(await caseStatus(ds, id)).toBe('SUBMITTED');
    expect(await caseHistory(ds, id)).toHaveLength(0);
  });

  it('B6: a history entry cannot be changed or deleted', async () => {
    const id = await insertCaseInStatus(ds, 'SUBMITTED', actor.id);
    await ds.transaction((m) => transitions.recordCreation(m, id, actor, 'trace-append-only'));
    const [entry] = await caseHistory(ds, id);
    expect(entry).toMatchObject({ action: 'APPLICATION_SUBMITTED', from_status: null, to_status: 'SUBMITTED' });

    await expect(ds.query(`UPDATE case_history SET actor_role = 'APPROVER' WHERE id = $1`, [entry.id])).rejects.toThrow(
      'case_history is append-only',
    );
    await expect(ds.query('DELETE FROM case_history WHERE id = $1', [entry.id])).rejects.toThrow('case_history is append-only');
    expect(await caseHistory(ds, id)).toEqual([entry]);
  });
});

/** Resolves once some backend in this database is waiting on a lock; fails after 5 seconds. */
async function waitForLockWait(ds: DataSource): Promise<void> {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const rows = (await ds.query(
      `SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`,
    )) as { n: number }[];
    if (rows[0].n > 0) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('Transaction 2 never waited on the row lock.');
}
