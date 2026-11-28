import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { centavosTransformer } from '../database/centavos.transformer';

/** The disbursement of a loan's principal (add-booking design D2; ADR-003 R3: one per case). Append-only. */
@Entity({ name: 'disbursement' })
export class Disbursement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'case_id', type: 'uuid', update: false })
  caseId: string;

  @Column({ name: 'loan_account_id', type: 'uuid', update: false })
  loanAccountId: string;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 64, update: false })
  idempotencyKey: string;

  @Column({ type: 'varchar', length: 64, update: false })
  reference: string;

  @Column({ name: 'amount_centavos', type: 'bigint', transformer: centavosTransformer, update: false })
  amountCentavos: number;

  @Column({ name: 'disbursed_at', type: 'timestamptz', update: false })
  disbursedAt: Date;

  @Column({ name: 'request_id', type: 'varchar', length: 64, update: false })
  requestId: string;

  @Column({ name: 'created_at', type: 'timestamptz', insert: false, update: false })
  createdAt: Date;
}
