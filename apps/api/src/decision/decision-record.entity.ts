import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { DecisionInputs, DecisionOutcome, KnockoutRule, RuleOutcome } from './engine';
import type { ReasonCode } from './reason-codes';
import type { Grade } from './scorecard-v1';

/**
 * One automated decision (ADR-004 R3). Append-only: inserted once, in the same
 * transaction as the case's status change; the database refuses any update or
 * delete (trigger). BIGINT DTI parts are kept as strings.
 */
@Entity({ name: 'decision_record' })
export class DecisionRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'case_id', type: 'uuid', update: false })
  caseId: string;

  @Column({ name: 'ruleset_version', type: 'varchar', length: 32, update: false })
  rulesetVersion: string;

  @Column({ name: 'scorecard_version', type: 'varchar', length: 32, update: false })
  scorecardVersion: string;

  @Column({ type: 'jsonb', update: false })
  inputs: DecisionInputs;

  @Column({ name: 'rule_results', type: 'jsonb', update: false })
  ruleResults: { rule: KnockoutRule; result: RuleOutcome }[];

  @Column({ name: 'dti_numerator', type: 'bigint', nullable: true, update: false })
  dtiNumerator: string | null;

  @Column({ name: 'dti_denominator', type: 'bigint', nullable: true, update: false })
  dtiDenominator: string | null;

  @Column({ type: 'smallint', nullable: true, update: false })
  score: number | null;

  @Column({ type: 'char', length: 1, nullable: true, update: false })
  grade: Grade | null;

  @Column({ type: 'enum', enum: ['AUTO_APPROVED', 'REFERRED', 'AUTO_DECLINED'], enumName: 'decision_outcome', update: false })
  outcome: DecisionOutcome;

  @Column({ name: 'reason_codes', type: 'text', array: true, update: false })
  reasonCodes: ReasonCode[];

  @Column({ name: 'request_id', type: 'varchar', length: 64, update: false })
  requestId: string;

  @Column({ name: 'decided_at', type: 'timestamptz', insert: false, update: false })
  decidedAt: Date;
}
