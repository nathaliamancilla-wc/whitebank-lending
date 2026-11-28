import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { centavosTransformer } from '../database/centavos.transformer';

/** The loan account the simulated core created (add-booking design D2; ADR-003 R3: one per case). Append-only. */
@Entity({ name: 'loan_account' })
export class LoanAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'case_id', type: 'uuid', update: false })
  caseId: string;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 64, update: false })
  idempotencyKey: string;

  @Column({ name: 'account_number', type: 'varchar', length: 64, update: false })
  accountNumber: string;

  @Column({ name: 'principal_centavos', type: 'bigint', transformer: centavosTransformer, update: false })
  principalCentavos: number;

  @Column({ name: 'interest_centavos', type: 'bigint', transformer: centavosTransformer, update: false })
  interestCentavos: number;

  @Column({ name: 'total_centavos', type: 'bigint', transformer: centavosTransformer, update: false })
  totalCentavos: number;

  @Column({ name: 'monthly_rate_bp', type: 'smallint', update: false })
  monthlyRateBp: number;

  @Column({ name: 'tenor_months', type: 'smallint', update: false })
  tenorMonths: number;

  /** `YYYY-MM-DD` (pg returns DATE as a string). */
  @Column({ name: 'booking_date', type: 'date', update: false })
  bookingDate: string;

  @Column({ name: 'request_id', type: 'varchar', length: 64, update: false })
  requestId: string;

  @Column({ name: 'created_at', type: 'timestamptz', insert: false, update: false })
  createdAt: Date;
}
