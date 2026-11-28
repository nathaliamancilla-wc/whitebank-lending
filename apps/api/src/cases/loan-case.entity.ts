import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Applicant } from '../applicants/applicant.entity';
import { centavosTransformer } from '../database/centavos.transformer';
import { StaffUser } from '../users/staff-user.entity';
import { CASE_STATUSES, type CaseStatus } from './case-status';

/**
 * A loan case (design D3). Its status changes only through
 * CaseTransitionService; the only other write of `status` is the initial
 * SUBMITTED on creation. Money in integer centavos (ADR-001 R1).
 */
@Entity({ name: 'loan_case' })
export class LoanCase {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Database identity; pg returns BIGINT as a string. Shown as the `PL-000001` reference. */
  @Column({ name: 'case_number', type: 'bigint', insert: false, update: false })
  caseNumber: string;

  @Column({ type: 'enum', enum: CASE_STATUSES, enumName: 'case_status' })
  status: CaseStatus;

  @Column({ name: 'product_code', type: 'varchar', length: 16 })
  productCode: string;

  @Column({ name: 'product_config_version', type: 'varchar', length: 16 })
  productConfigVersion: string;

  @Column({ name: 'applicant_id', type: 'uuid' })
  applicantId: string;

  @ManyToOne(() => Applicant)
  @JoinColumn({ name: 'applicant_id' })
  applicant?: Applicant;

  @Column({ name: 'amount_centavos', type: 'bigint', transformer: centavosTransformer })
  amountCentavos: number;

  @Column({ name: 'tenor_months', type: 'smallint' })
  tenorMonths: number;

  @Column({ name: 'declared_monthly_income_centavos', type: 'bigint', transformer: centavosTransformer })
  declaredMonthlyIncomeCentavos: number;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => StaffUser)
  @JoinColumn({ name: 'created_by' })
  creator?: StaffUser;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 64 })
  idempotencyKey: string;

  @Column({ name: 'created_at', type: 'timestamptz', insert: false, update: false })
  createdAt: Date;

  @Column({ name: 'updated_at', type: 'timestamptz', insert: false })
  updatedAt: Date;
}
