import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { centavosTransformer } from '../database/centavos.transformer';
import type { Grade } from '../decision/scorecard-v1';
import { DECLINE_REASON_CODES, type DeclineReasonCode } from './decline-reasons';
import { StaffUser } from '../users/staff-user.entity';

export const REFERRAL_OUTCOMES = ['APPROVED', 'DECLINED'] as const;
export type ReferralOutcome = (typeof REFERRAL_OUTCOMES)[number];

/**
 * The approver's decision on a recommendation (add-referral-approval design
 * D2). Append-only, one per case. The database refuses a decider who is the
 * recommender and copies of case or recommender that differ from the
 * recommendation's (composite foreign key). An approval stores the approved
 * amount, tenor and grade the offer uses (A-56); a decline stores its reason
 * code (A-72) and reason.
 */
@Entity({ name: 'referral_decision' })
export class ReferralDecision {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'recommendation_id', type: 'uuid', update: false })
  recommendationId: string;

  @Column({ name: 'case_id', type: 'uuid', update: false })
  caseId: string;

  @Column({ name: 'recommended_by', type: 'uuid', update: false })
  recommendedBy: string;

  @Column({ name: 'decided_by', type: 'uuid', update: false })
  decidedBy: string;

  @ManyToOne(() => StaffUser)
  @JoinColumn({ name: 'decided_by' })
  decider?: StaffUser;

  @Column({
    type: 'enum',
    enum: REFERRAL_OUTCOMES,
    enumName: 'referral_outcome',
    update: false,
  })
  outcome: ReferralOutcome;

  @Column({
    name: 'amount_centavos',
    type: 'bigint',
    nullable: true,
    transformer: centavosTransformer,
    update: false,
  })
  amountCentavos: number | null;

  @Column({
    name: 'tenor_months',
    type: 'smallint',
    nullable: true,
    update: false,
  })
  tenorMonths: number | null;

  @Column({ type: 'char', length: 1, nullable: true, update: false })
  grade: Grade | null;

  @Column({ type: 'text', nullable: true, update: false })
  reason: string | null;

  /** A decline's reason code (A-72); null for approvals and for declines stored before it existed. */
  @Column({
    name: 'reason_code',
    type: 'enum',
    enum: DECLINE_REASON_CODES,
    enumName: 'decline_reason',
    nullable: true,
    update: false,
  })
  reasonCode: DeclineReasonCode | null;

  @Column({ name: 'request_id', type: 'varchar', length: 64, update: false })
  requestId: string;

  @Column({
    name: 'decided_at',
    type: 'timestamptz',
    insert: false,
    update: false,
  })
  decidedAt: Date;
}
