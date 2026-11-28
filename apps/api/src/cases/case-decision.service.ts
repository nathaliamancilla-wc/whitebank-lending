import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { DecisionRecord } from '../decision/decision-record.entity';
import { DecisionService } from '../decision/decision.service';
import type { DecisionOutcome } from '../decision/engine';
import type { CaseStatus } from './case-status';
import { CASE_NOT_FOUND_DETAIL, CaseTransitionService } from './case-transition.service';
import { LoanCase } from './loan-case.entity';

export const ALREADY_DECIDED_DETAIL = 'This case has already been decided.';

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

/** `YYYY-MM-DD` of an instant in Philippine time (A-31). */
export function manilaDate(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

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
      await this.transitions.apply(m, { caseId, to: STATUS_FOR[result.outcome], action: ACTION_FOR[result.outcome], actor, requestId });
    });
  }
}
