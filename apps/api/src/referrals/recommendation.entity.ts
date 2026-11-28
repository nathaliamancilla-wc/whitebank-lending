import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { centavosTransformer } from '../database/centavos.transformer';
import { StaffUser } from '../users/staff-user.entity';
import { OVERRIDE_REASON_CODES, type OverrideReasonCode, RECOMMENDATION_KINDS, type RecommendationKind } from './override-reasons';

/**
 * The loan officer's recommendation on a referred case (add-referral-approval
 * design D2). Append-only, one per case. For both approve kinds it stores the
 * terms (a copy of the request for "approve as requested"); a decline has none.
 */
@Entity({ name: 'recommendation' })
export class Recommendation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'case_id', type: 'uuid', update: false })
  caseId: string;

  @Column({
    type: 'enum',
    enum: RECOMMENDATION_KINDS,
    enumName: 'recommendation_kind',
    update: false,
  })
  kind: RecommendationKind;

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

  @Column({
    name: 'override_reason',
    type: 'enum',
    enum: OVERRIDE_REASON_CODES,
    enumName: 'override_reason',
    nullable: true,
    update: false,
  })
  overrideReason: OverrideReasonCode | null;

  @Column({ type: 'text', nullable: true, update: false })
  rationale: string | null;

  @Column({ name: 'recommended_by', type: 'uuid', update: false })
  recommendedBy: string;

  @ManyToOne(() => StaffUser)
  @JoinColumn({ name: 'recommended_by' })
  recommender?: StaffUser;

  @Column({ name: 'request_id', type: 'varchar', length: 64, update: false })
  requestId: string;

  @Column({
    name: 'recommended_at',
    type: 'timestamptz',
    insert: false,
    update: false,
  })
  recommendedAt: Date;
}
