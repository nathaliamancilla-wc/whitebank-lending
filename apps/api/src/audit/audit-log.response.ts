import type { CaseStatus } from '../cases/case-status';
import type { StaffRole } from '../users/staff-role';

/** One activity-history entry as the audit log lists it (audit-log spec). IDs of entries are BIGINT, sent as strings. */
export interface AuditEntry {
  id: string;
  caseId: string;
  caseReference: string;
  /** The actor, with the role they held when they acted. */
  actor: { id: string; displayName: string; role: StaffRole };
  action: string;
  fromStatus: CaseStatus | null;
  toStatus: CaseStatus;
  occurredAt: string;
  requestId: string;
}

/** A page of the audit log, newest first; `nextBefore` asks for the next (older) page, null when there is none. */
export interface AuditLogResponse {
  items: AuditEntry[];
  nextBefore: string | null;
}
