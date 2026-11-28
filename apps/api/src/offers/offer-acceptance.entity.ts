import { Column, Entity, PrimaryColumn } from 'typeorm';
import { centavosTransformer } from '../database/centavos.transformer';

/**
 * The offer terms the simulated borrower accepted and e-signed (add-booking
 * design D2, D9; A-38). Append-only: one row per case, never changed; booking
 * uses these stored terms. Money in centavos, rate in basis points (ADR-001).
 */
@Entity({ name: 'offer_acceptance' })
export class OfferAcceptance {
  @PrimaryColumn({ name: 'case_id', type: 'uuid', update: false })
  caseId: string;

  @Column({ name: 'amount_centavos', type: 'bigint', transformer: centavosTransformer, update: false })
  amountCentavos: number;

  @Column({ name: 'tenor_months', type: 'smallint', update: false })
  tenorMonths: number;

  @Column({ type: 'char', length: 1, update: false })
  grade: string;

  @Column({ name: 'monthly_rate_bp', type: 'smallint', update: false })
  monthlyRateBp: number;

  @Column({ name: 'interest_centavos', type: 'bigint', transformer: centavosTransformer, update: false })
  interestCentavos: number;

  @Column({ name: 'total_repayable_centavos', type: 'bigint', transformer: centavosTransformer, update: false })
  totalRepayableCentavos: number;

  @Column({ name: 'esign_key', type: 'varchar', length: 64, update: false })
  esignKey: string;

  @Column({ name: 'envelope_id', type: 'varchar', length: 64, update: false })
  envelopeId: string;

  @Column({ name: 'signed_at', type: 'timestamptz', update: false })
  signedAt: Date;

  @Column({ name: 'recorded_by', type: 'uuid', update: false })
  recordedBy: string;

  @Column({ name: 'request_id', type: 'varchar', length: 64, update: false })
  requestId: string;

  @Column({ name: 'recorded_at', type: 'timestamptz', insert: false, update: false })
  recordedAt: Date;
}
