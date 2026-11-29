import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { manilaDate } from '../common/manila-date';
import { DecisionRecord } from '../decision/decision-record.entity';
import { DecisionService, type Evaluation } from '../decision/decision.service';
import type { DecisionOutcome } from '../decision/engine';
import { PROVIDER_UNAVAILABLE_CODES, type ReasonCode } from '../decision/reason-codes';
import { Recommendation } from '../referrals/recommendation.entity';
import type { CaseStatus } from './case-status';
import { CASE_NOT_FOUND_DETAIL, CaseTransitionService } from './case-transition.service';
import { LoanCase } from './loan-case.entity';

export const ALREADY_DECIDED_DETAIL = 'This case has already been decided.';
export const CANNOT_DECIDE_AGAIN_DETAIL =
  'This case can be decided again only while it is referred because a provider was unavailable, before any recommendation.';

const STATUS_FOR: Record<DecisionOutcome, CaseStatus> = {
  AUTO_APPROVED: 'APPROVED',
  REFERRED: 'REFERRED',
  AUTO_DECLINED: 'AUTO_DECLINED',
};
const ACTION_FOR: Record<DecisionOutcome, string> = {
  AUTO_APPROVED: 'DECISION_AUTO_APPROVED',
  REFERRED: 'DECISION_REFERRED',
  AUTO_DECLINED: 'DECISION_AUTO_DECLINED',
};
/** Decide-again actions; only these may use the REFERRED moves in RERUN_TRANSITIONS (design D4). */
const RERUN_ACTION_FOR: Record<DecisionOutcome, string> = {
  AUTO_APPROVED: 'DECISION_RERUN_AUTO_APPROVED',
  REFERRED: 'DECISION_RERUN_REFERRED',
  AUTO_DECLINED: 'DECISION_RERUN_AUTO_DECLINED',
};

/**
 * Whether a case can be decided again (X3, A-79, design D2/D8): referred, its
 * latest decision carries a provider-unavailable code, and nobody has
 * recommended on it yet. The one rule for both the API check and the view.
 */
export function canDecideAgain(status: CaseStatus, latestReasonCodes: readonly ReasonCode[] | null, hasRecommendation: boolean): boolean {
  return (
    status === 'REFERRED' && !hasRecommendation && latestReasonCodes !== null && latestReasonCodes.some((c) => PROVIDER_UNAVAILABLE_CODES.includes(c))
  );
}

const latestDecision = (m: EntityManager, caseId: string) =>
  m.findOne(DecisionRecord, { where: { caseId }, order: { decidedAt: 'DESC', id: 'DESC' } });

/**
 * Decides a case and applies the result (add-credit-decision design D6). Provider
 * data is gathered with no lock held; then one transaction locks the case,
 * re-checks it is still SUBMITTED (409 otherwise), stores the decision record and
 * moves the case with its history entry (non-negotiables 8, 10, 12).
 */
@Injectable()
export class CaseDecisionService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly decisions: DecisionService,
    private readonly transitions: CaseTransitionService,
  ) {}

  async decide(caseId: string, actor: Pick<AuthenticatedUser, 'id' | 'role'>, requestId: string): Promise<void> {
    const c = await this.ds.getRepository(LoanCase).findOne({ where: { id: caseId }, relations: { applicant: true } });
    if (!c || !c.applicant) throw new NotFoundException(CASE_NOT_FOUND_DETAIL);
    if (c.status !== 'SUBMITTED') throw new ConflictException(ALREADY_DECIDED_DETAIL);

    const { inputs, versions, result } = await this.decisions.evaluate(c.applicantId, {
      amountCentavos: c.amountCentavos,
      tenorMonths: c.tenorMonths,
      declaredMonthlyIncomeCentavos: c.declaredMonthlyIncomeCentavos,
      birthDate: c.applicant.birthDate,
      asOfDate: manilaDate(c.createdAt),
    });

    await this.ds.transaction(async (m) => {
      const locked = await m.createQueryBuilder(LoanCase, 'c').setLock('pessimistic_write').where('c.id = :id', { id: caseId }).getOne();
      if (!locked || locked.status !== 'SUBMITTED') throw new ConflictException(ALREADY_DECIDED_DETAIL);
      await this.store(m, caseId, { inputs, versions, result }, ACTION_FOR, actor, requestId);
    });
  }

  /**
   * Decides an outage referral again (X3, design D2, D3). Checks eligibility,
   * asks the providers again with no lock held, then one transaction locks the
   * case and re-checks that it is still eligible and that its latest decision
   * is the one checked first (so two reruns at once apply once). A new record
   * is appended; earlier ones stay (ADR-004 R4).
   */
  async redecide(caseId: string, actor: Pick<AuthenticatedUser, 'id' | 'role'>, requestId: string): Promise<void> {
    const c = await this.ds.getRepository(LoanCase).findOne({ where: { id: caseId } });
    if (!c) throw new NotFoundException(CASE_NOT_FOUND_DETAIL);
    const before = await latestDecision(this.ds.manager, caseId);
    const hasRec = await this.ds.getRepository(Recommendation).exists({ where: { caseId } });
    if (!before || !canDecideAgain(c.status, before.reasonCodes, hasRec)) throw new ConflictException(CANNOT_DECIDE_AGAIN_DETAIL);

    // Same application fields and as-of date as the stored decision (A-79); fresh provider answers.
    const evaluation = await this.decisions.evaluate(c.applicantId, before.inputs.application);

    await this.ds.transaction(async (m) => {
      const locked = await this.transitions.lock(m, caseId);
      const latest = await latestDecision(m, caseId);
      const recNow = await m.exists(Recommendation, { where: { caseId } });
      if (!latest || latest.id !== before.id || !canDecideAgain(locked.status, latest.reasonCodes, recNow)) {
        throw new ConflictException(CANNOT_DECIDE_AGAIN_DETAIL);
      }
      await this.store(m, caseId, evaluation, RERUN_ACTION_FOR, actor, requestId);
    });
  }

  /** The one place a decision is written: its record, then the status change with its history entry (design D5). */
  private async store(
    m: EntityManager,
    caseId: string,
    { inputs, versions, result }: Evaluation,
    actions: Record<DecisionOutcome, string>,
    actor: Pick<AuthenticatedUser, 'id' | 'role'>,
    requestId: string,
  ): Promise<void> {
    await m.insert(DecisionRecord, {
      caseId,
      rulesetVersion: versions.ruleset,
      scorecardVersion: versions.scorecard,
      inputs,
      ruleResults: result.ruleResults,
      dtiNumerator: result.dti?.numerator ?? null,
      dtiDenominator: result.dti?.denominator ?? null,
      score: result.score,
      grade: result.grade,
      outcome: result.outcome,
      reasonCodes: result.reasonCodes,
      requestId,
    });
    await this.transitions.apply(m, { caseId, to: STATUS_FOR[result.outcome], action: actions[result.outcome], actor, requestId });
  }
}
