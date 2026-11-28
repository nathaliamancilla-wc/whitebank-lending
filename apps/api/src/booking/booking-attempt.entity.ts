import type { ProviderFailure } from '@whitebank/contracts';
import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { STAFF_ROLES, type StaffRole } from '../users/staff-role';
import { StaffUser } from '../users/staff-user.entity';

export const ATTEMPT_KINDS = ['BOOKING', 'DISBURSEMENT'] as const;
export type AttemptKind = (typeof ATTEMPT_KINDS)[number];
export const ATTEMPT_OUTCOMES = ['SUCCEEDED', 'FAILED'] as const;
export type AttemptOutcome = (typeof ATTEMPT_OUTCOMES)[number];

/** One call to the core or the disbursement service for a case (add-booking design D2, D5). Append-only. */
@Entity({ name: 'booking_attempt' })
export class BookingAttempt {
  /** Database identity (BIGINT, a string); gives the order of attempts. */
  @PrimaryColumn({ type: 'bigint', insert: false, update: false })
  id: string;

  @Column({ name: 'case_id', type: 'uuid', update: false })
  caseId: string;

  @Column({ type: 'enum', enum: ATTEMPT_KINDS, enumName: 'booking_attempt_kind', update: false })
  kind: AttemptKind;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 64, update: false })
  idempotencyKey: string;

  @Column({ type: 'enum', enum: ATTEMPT_OUTCOMES, enumName: 'booking_attempt_outcome', update: false })
  outcome: AttemptOutcome;

  @Column({ name: 'failure_reason', type: 'enum', enum: ['outage', 'timeout', 'malformed'], enumName: 'provider_failure', nullable: true, update: false })
  failureReason: ProviderFailure | null;

  @Column({ name: 'actor_id', type: 'uuid', update: false })
  actorId: string;

  @ManyToOne(() => StaffUser)
  @JoinColumn({ name: 'actor_id' })
  actor?: StaffUser;

  @Column({ name: 'actor_role', type: 'enum', enum: STAFF_ROLES, enumName: 'staff_role', update: false })
  actorRole: StaffRole;

  @Column({ name: 'request_id', type: 'varchar', length: 64, update: false })
  requestId: string;

  @Column({ name: 'attempted_at', type: 'timestamptz', insert: false, update: false })
  attemptedAt: Date;
}
