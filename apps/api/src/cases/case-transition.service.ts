import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CaseHistoryEntry } from './case-history-entry.entity';
import type { CaseStatus } from './case-status';
import { isAllowedTransition } from './case-transitions';
import { LoanCase } from './loan-case.entity';

export const CASE_NOT_FOUND_DETAIL = 'Case not found.';
export const APPLICATION_SUBMITTED = 'APPLICATION_SUBMITTED';

export interface TransitionRequest {
  caseId: string;
  to: CaseStatus;
  /** What happened, e.g. `DECISION_REFERRED`; stored in the history entry. */
  action: string;
  actor: Pick<AuthenticatedUser, 'id' | 'role'>;
  requestId: string;
}

/**
 * The one writer of case status changes and their history (design D4,
 * AGENTS.md non-negotiables 10 and 12). Every method runs on the caller's
 * EntityManager, so the change, its history entry and anything else the
 * caller writes commit or roll back together.
 */
@Injectable()
export class CaseTransitionService {
  /**
   * Locks the case row, checks the move against docs/domain.md §9, then updates
   * the status and appends the history entry. An illegal move throws 409 and
   * writes nothing. Concurrent calls on one case serialize on the row lock, and
   * the second re-checks against the first one's result.
   */
  async apply(manager: EntityManager, req: TransitionRequest): Promise<CaseStatus> {
    const current = await this.lock(manager, req.caseId);
    if (!isAllowedTransition(current.status, req.to, req.action)) {
      throw new ConflictException(`This case is ${current.status} and cannot move to ${req.to}.`);
    }

    await manager
      .createQueryBuilder()
      .update(LoanCase)
      .set({ status: req.to, updatedAt: () => 'now()' })
      .where('id = :id', { id: req.caseId })
      .execute();
    await this.append(manager, {
      caseId: req.caseId,
      actor: req.actor,
      action: req.action,
      fromStatus: current.status,
      toStatus: req.to,
      requestId: req.requestId,
    });
    return req.to;
  }

  /**
   * Locks the case row (`SELECT ... FOR UPDATE`) in the caller's transaction and
   * returns it as committed now; 404 if it does not exist. Concurrent callers
   * queue here (ADR-003 R4). Locking again in the same transaction is allowed.
   */
  async lock(manager: EntityManager, caseId: string): Promise<LoanCase> {
    const current = await manager.createQueryBuilder(LoanCase, 'c').setLock('pessimistic_write').where('c.id = :id', { id: caseId }).getOne();
    if (!current) throw new NotFoundException(CASE_NOT_FOUND_DETAIL);
    return current;
  }

  /** The first history entry of a case just inserted as SUBMITTED, in the same transaction as the insert. */
  async recordCreation(
    manager: EntityManager,
    caseId: string,
    actor: Pick<AuthenticatedUser, 'id' | 'role'>,
    requestId: string,
  ): Promise<void> {
    await this.append(manager, {
      caseId,
      actor,
      action: APPLICATION_SUBMITTED,
      fromStatus: null,
      toStatus: 'SUBMITTED',
      requestId,
    });
  }

  private async append(
    manager: EntityManager,
    entry: {
      caseId: string;
      actor: Pick<AuthenticatedUser, 'id' | 'role'>;
      action: string;
      fromStatus: CaseStatus | null;
      toStatus: CaseStatus;
      requestId: string;
    },
  ): Promise<void> {
    await manager.insert(CaseHistoryEntry, {
      caseId: entry.caseId,
      actorId: entry.actor.id,
      actorRole: entry.actor.role,
      action: entry.action,
      fromStatus: entry.fromStatus,
      toStatus: entry.toStatus,
      requestId: entry.requestId,
    });
  }
}
