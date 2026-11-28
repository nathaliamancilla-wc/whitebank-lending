import { Column, Entity, PrimaryColumn } from 'typeorm';
import { centavosTransformer } from '../database/centavos.transformer';

/** One installment of the schedule the simulated core calculated (ADR-001 R4, R6). Append-only. */
@Entity({ name: 'loan_schedule_row' })
export class LoanScheduleRow {
  @PrimaryColumn({ name: 'loan_account_id', type: 'uuid', update: false })
  loanAccountId: string;

  @PrimaryColumn({ name: 'installment_number', type: 'smallint', update: false })
  installmentNumber: number;

  /** `YYYY-MM-DD`. */
  @Column({ name: 'due_date', type: 'date', update: false })
  dueDate: string;

  @Column({ name: 'principal_centavos', type: 'bigint', transformer: centavosTransformer, update: false })
  principalCentavos: number;

  @Column({ name: 'interest_centavos', type: 'bigint', transformer: centavosTransformer, update: false })
  interestCentavos: number;

  @Column({ name: 'total_centavos', type: 'bigint', transformer: centavosTransformer, update: false })
  totalCentavos: number;
}
