import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { STAFF_ROLES, type StaffRole } from '../users/staff-role';
import { StaffUser } from '../users/staff-user.entity';
import { CASE_STATUSES, type CaseStatus } from './case-status';

/**
 * One status change of a case: who, what, when, before and after (AGENTS.md
 * non-negotiable 12). Append-only: written only by CaseTransitionService, and
 * the database refuses any UPDATE or DELETE (trigger, assumption A-22).
 */
@Entity({ name: 'case_history' })
export class CaseHistoryEntry {
  /** Database identity (BIGINT, returned as a string); gives the order of entries. */
  @PrimaryColumn({ type: 'bigint', insert: false, update: false })
  id: string;

  @Column({ name: 'case_id', type: 'uuid', update: false })
  caseId: string;

  @Column({ name: 'actor_id', type: 'uuid', update: false })
  actorId: string;

  @ManyToOne(() => StaffUser)
  @JoinColumn({ name: 'actor_id' })
  actor?: StaffUser;

  /** The actor's role at the time of the change. */
  @Column({ name: 'actor_role', type: 'enum', enum: STAFF_ROLES, enumName: 'staff_role', update: false })
  actorRole: StaffRole;

  @Column({ type: 'varchar', length: 64, update: false })
  action: string;

  /** Null for the creation entry. */
  @Column({ name: 'from_status', type: 'enum', enum: CASE_STATUSES, enumName: 'case_status', nullable: true, update: false })
  fromStatus: CaseStatus | null;

  @Column({ name: 'to_status', type: 'enum', enum: CASE_STATUSES, enumName: 'case_status', update: false })
  toStatus: CaseStatus;

  @Column({ name: 'request_id', type: 'varchar', length: 64, update: false })
  requestId: string;

  @Column({ name: 'occurred_at', type: 'timestamptz', insert: false, update: false })
  occurredAt: Date;
}
