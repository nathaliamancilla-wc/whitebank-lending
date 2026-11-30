import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { CaseHistoryEntry } from '../cases/case-history-entry.entity';
import type { CaseStatus } from '../cases/case-status';
import { formatCaseReference } from '../cases/case.view';
import { LoanCase } from '../cases/loan-case.entity';
import { StaffUser } from '../users/staff-user.entity';
import type { StaffRole } from '../users/staff-role';
import type { AuditLogQuery } from './audit-log.query';
import type { AuditEntry, AuditLogResponse } from './audit-log.response';

const DEFAULT_LIMIT = 50;

type Row = {
  id: string;
  caseId: string;
  caseNumber: string;
  actorId: string;
  displayName: string;
  actorRole: StaffRole;
  action: string;
  fromStatus: CaseStatus | null;
  toStatus: CaseStatus;
  occurredAt: Date;
  requestId: string;
};

/**
 * The cross-case audit log (add-audit-log-and-alerts D3): the append-only
 * activity history of every case, newest first, read-only. Nothing is written
 * here and no new table exists; it is the same history the case page shows (A-22).
 */
@Injectable()
export class AuditLogService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async page(query: AuditLogQuery): Promise<AuditLogResponse> {
    const limit = query.limit ? Number(query.limit) : DEFAULT_LIMIT;
    const qb = this.ds
      .getRepository(CaseHistoryEntry)
      .createQueryBuilder('h')
      .innerJoin(StaffUser, 'u', 'u.id = h.actor_id')
      .innerJoin(LoanCase, 'c', 'c.id = h.case_id')
      .select('h.id', 'id')
      .addSelect('h.case_id', 'caseId')
      .addSelect('c.case_number', 'caseNumber')
      .addSelect('u.id', 'actorId')
      .addSelect('u.display_name', 'displayName')
      .addSelect('h.actor_role', 'actorRole')
      .addSelect('h.action', 'action')
      .addSelect('h.from_status', 'fromStatus')
      .addSelect('h.to_status', 'toStatus')
      .addSelect('h.occurred_at', 'occurredAt')
      .addSelect('h.request_id', 'requestId')
      .orderBy('h.id', 'DESC')
      .limit(limit + 1);
    // `PL-000005` → case number 5; the pattern keeps it within BIGINT (P4).
    if (query.caseReference) qb.andWhere('c.case_number = :caseNumber', { caseNumber: String(BigInt(query.caseReference.slice(3))) });
    if (query.actor) qb.andWhere('u.username = :actor', { actor: query.actor });
    if (query.action) qb.andWhere('h.action = :action', { action: query.action });
    if (query.before) qb.andWhere('h.id < :before', { before: query.before });

    const rows = await qb.getRawMany<Row>();
    const more = rows.length > limit;
    const page = more ? rows.slice(0, limit) : rows;
    return { items: page.map(toEntry), nextBefore: more ? String(page[page.length - 1].id) : null };
  }
}

function toEntry(r: Row): AuditEntry {
  return {
    id: String(r.id),
    caseId: r.caseId,
    caseReference: formatCaseReference(r.caseNumber),
    actor: { id: r.actorId, displayName: r.displayName, role: r.actorRole },
    action: r.action,
    fromStatus: r.fromStatus,
    toStatus: r.toStatus,
    occurredAt: new Date(r.occurredAt).toISOString(),
    requestId: r.requestId,
  };
}
