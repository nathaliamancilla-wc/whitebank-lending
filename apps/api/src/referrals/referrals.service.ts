import { ConflictException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import { CaseTransitionService } from '../cases/case-transition.service';
import type { CaseView } from '../cases/case.view';
import { CasesService, type Trace } from '../cases/cases.service';
import type { LoanCase } from '../cases/loan-case.entity';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { fieldErrors } from '../common/field-error';
import { DecisionRecord } from '../decision/decision-record.entity';
import { StaffUser } from '../users/staff-user.entity';
import { approvalBlock, isApprovableGrade, isConflictBlock } from './approval-rule';
import type { DeclineReasonCode } from './decline-reasons';
import {
  DECLINE_ONLY_DETAIL,
  NOT_AWAITING_APPROVAL_DETAIL,
  NOT_REFERRED_DETAIL,
  RECOMMENDATION_ACTION,
  RECOMMENDER_DETAIL,
  REFERRAL_APPROVED,
  REFERRAL_DECLINED,
} from './override-reasons';
import { Recommendation } from './recommendation.entity';
import { counterOfferErrors, recommendationShapeErrors } from './recommendation-shape';
import { ReferralDecision } from './referral-decision.entity';
import { BLOCK_DETAIL } from './referral-messages';
import type { RecommendationDto } from './referrals.dto';

type Actor = Pick<AuthenticatedUser, 'id' | 'role'>;

/**
 * Referral review (referral-approval spec, add-referral-approval design D3–D6).
 * Every action locks the case row and re-checks its status inside one
 * transaction with the record it writes and the status change with its history
 * (non-negotiables 10, 12; ADR-002 R5, ADR-003 R4). Free-text rationale and
 * reasons are never logged (non-negotiable 13).
 */
@Injectable()
export class ReferralsService {
  private readonly logger = new Logger(ReferralsService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly cases: CasesService,
    private readonly transitions: CaseTransitionService,
  ) {}

  /** The creating officer recommends on a REFERRED case (design D3). */
  async recommend(caseId: string, dto: RecommendationDto, actor: Actor, trace: Trace): Promise<CaseView> {
    await this.cases.assertCreator(caseId, actor, trace);
    const shape = recommendationShapeErrors(dto);
    if (shape.length > 0) throw fieldErrors(shape);

    await this.ds.transaction(async (m) => {
      const c = await this.transitions.lock(m, caseId);
      if (c.status !== 'REFERRED') throw new ConflictException(NOT_REFERRED_DETAIL);
      const decision = await latestDecision(m, caseId);
      if (dto.kind !== 'DECLINE' && !isApprovableGrade(decision?.grade ?? null)) throw new ConflictException(DECLINE_ONLY_DETAIL);

      let terms: { amountCentavos: number | null; tenorMonths: number | null } = { amountCentavos: null, tenorMonths: null };
      if (dto.kind === 'APPROVE_AS_REQUESTED')
        terms = {
          amountCentavos: c.amountCentavos,
          tenorMonths: c.tenorMonths,
        };
      if (dto.kind === 'COUNTER_OFFER') {
        const counter = {
          amountCentavos: dto.amountCentavos as number,
          tenorMonths: dto.tenorMonths as number,
        };
        const errors = counterOfferErrors(counter, c);
        if (errors.length > 0) throw fieldErrors(errors);
        terms = counter;
      }
      const override =
        dto.kind === 'APPROVE_AS_REQUESTED'
          ? null
          : {
              reason: dto.overrideReasonCode ?? null,
              rationale: (dto.rationale as string).trim(),
            };

      await m.insert(Recommendation, {
        caseId,
        kind: dto.kind,
        ...terms,
        overrideReason: override?.reason ?? null,
        rationale: override?.rationale ?? null,
        recommendedBy: actor.id,
        requestId: trace.requestId,
      });
      await this.transitions.apply(m, {
        caseId,
        to: 'PENDING_APPROVAL',
        action: RECOMMENDATION_ACTION[dto.kind],
        actor,
        requestId: trace.requestId,
      });
    });
    return this.cases.view(caseId);
  }

  /** An approver approves within authority and grades (design D4); never the recommender (D6). */
  async approve(caseId: string, actor: Actor, trace: Trace): Promise<CaseView> {
    await this.ds.transaction(async (m) => {
      const { rec } = await this.lockPending(m, caseId, actor, trace);
      this.refuseRecommender(rec, actor, trace, caseId);
      const decision = await latestDecision(m, caseId);
      const grade = decision?.grade ?? null;
      // Authority and grades from the database, read in this transaction (not the session copy).
      const approver = await m.findOneByOrFail(StaffUser, { id: actor.id });
      const block = approvalBlock(approver, rec, grade);
      if (block) {
        if (isConflictBlock(block)) throw new ConflictException(BLOCK_DETAIL[block]);
        this.logger.warn(`[${trace.requestId}] ${trace.method} ${trace.route} approval refused reason=${block} user=${actor.id} case=${caseId}`);
        throw new ForbiddenException(BLOCK_DETAIL[block]);
      }
      await m.insert(ReferralDecision, {
        recommendationId: rec.id,
        caseId,
        recommendedBy: rec.recommendedBy,
        decidedBy: actor.id,
        outcome: 'APPROVED',
        amountCentavos: rec.amountCentavos,
        tenorMonths: rec.tenorMonths,
        grade,
        reason: null,
        requestId: trace.requestId,
      });
      await this.transitions.apply(m, {
        caseId,
        to: 'APPROVED',
        action: REFERRAL_APPROVED,
        actor,
        requestId: trace.requestId,
      });
    });
    return this.cases.view(caseId);
  }

  /** Any approver but the recommender declines, with a reason code and a reason (A-51, A-52, A-72). */
  async decline(caseId: string, input: { reasonCode: DeclineReasonCode; reason: string }, actor: Actor, trace: Trace): Promise<CaseView> {
    await this.ds.transaction(async (m) => {
      const { rec } = await this.lockPending(m, caseId, actor, trace);
      this.refuseRecommender(rec, actor, trace, caseId);
      await m.insert(ReferralDecision, {
        recommendationId: rec.id,
        caseId,
        recommendedBy: rec.recommendedBy,
        decidedBy: actor.id,
        outcome: 'DECLINED',
        amountCentavos: null,
        tenorMonths: null,
        grade: null,
        reason: input.reason.trim(),
        reasonCode: input.reasonCode,
        requestId: trace.requestId,
      });
      await this.transitions.apply(m, {
        caseId,
        to: 'DECLINED',
        action: REFERRAL_DECLINED,
        actor,
        requestId: trace.requestId,
      });
    });
    return this.cases.view(caseId);
  }

  /**
   * Visibility for the approver's actions, inside the lock (design D4, A-57):
   * no case or no recommendation → 404 (never put before approvers); a
   * recommendation but no longer pending → 409 with a detail that names no
   * outcome, so the loser of a race learns nothing it could not see before.
   */
  private async lockPending(m: EntityManager, caseId: string, actor: Actor, trace: Trace): Promise<{ c: LoanCase; rec: Recommendation }> {
    const c = await this.transitions.lock(m, caseId);
    const rec = await m.findOne(Recommendation, { where: { caseId } });
    if (!rec) this.cases.refuseCase(caseId, actor, trace);
    if (c.status !== 'PENDING_APPROVAL') throw new ConflictException(NOT_AWAITING_APPROVAL_DETAIL);
    return { c, rec };
  }

  /** 403 for the user who recommended (R5), compared by stored user ID, with an IDs-only warn line. */
  private refuseRecommender(rec: Recommendation, actor: Actor, trace: Trace, caseId: string): void {
    if (rec.recommendedBy !== actor.id) return;
    this.logger.warn(`[${trace.requestId}] ${trace.method} ${trace.route} recommender refused user=${actor.id} case=${caseId}`);
    throw new ForbiddenException(RECOMMENDER_DETAIL);
  }
}

function latestDecision(m: EntityManager, caseId: string): Promise<DecisionRecord | null> {
  return m.findOne(DecisionRecord, {
    where: { caseId },
    order: { decidedAt: 'DESC', id: 'DESC' },
  });
}
