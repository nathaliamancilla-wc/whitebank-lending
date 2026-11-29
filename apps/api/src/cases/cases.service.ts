import { ConflictException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import { ApplicantsService } from '../applicants/applicants.service';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { fieldError } from '../common/field-error';
import { routePattern } from '../common/problem-details.filter';
import type { RequestWithId } from '../common/request-id.middleware';
import { stackWithoutMessage } from '../common/stack';
import { DecisionRecord } from '../decision/decision-record.entity';
import { ReferralDecision } from '../referrals/referral-decision.entity';
import { CaseDecisionService } from './case-decision.service';
import { type CaseBookingParts, loadBookingParts } from './case-booking.view';
import { CaseHistoryEntry } from './case-history-entry.entity';
import { loadReferralPart, type ReferralView } from './case-referral.view';
import { canViewCase } from './case-visibility';
import { CASE_NOT_FOUND_DETAIL, CaseTransitionService } from './case-transition.service';
import { type CaseListItemView, type CaseView, formatCaseReference } from './case.view';
import { toDecisionView, toEarlierDecisionView } from './decision.view';
import type { CreateCaseDto } from './dto/create-case.dto';
import { LoanCase } from './loan-case.entity';
import { APPLICANT_MESSAGE, PRODUCT_CODE, PRODUCT_CONFIG_VERSION } from './product';

export const KEY_REUSED_DETAIL = 'This Idempotency-Key was already used for a different application.';

type Actor = Pick<AuthenticatedUser, 'id' | 'role'>;
/** Request facts for refusal log lines (IDs only, non-negotiable 13). */
export type Trace = { requestId: string; clientRequestId?: string; method: string; route: string };

export function traceOf(req: RequestWithId): Trace {
  return { requestId: req.requestId as string, clientRequestId: req.clientRequestId, method: req.method, route: routePattern(req) };
}

@Injectable()
export class CasesService {
  private readonly logger = new Logger(CasesService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly applicants: ApplicantsService,
    private readonly transitions: CaseTransitionService,
    private readonly caseDecisions: CaseDecisionService,
  ) {}

  /**
   * Saves a valid application as a SUBMITTED case with its first history entry,
   * in one transaction, exactly once per officer and idempotency key (design D5,
   * A-20). A repeat with the same body returns the original case
   * (`created: false`); a different body is refused with 422 and saves nothing.
   * The creator is the session user, never a body field (ADR-002 R6).
   */
  async create(dto: CreateCaseDto, idempotencyKey: string, actor: Actor, requestId: string): Promise<{ created: boolean; view: CaseView }> {
    const { created, id } = await this.saveApplication(dto, idempotencyKey, actor, requestId);
    if (created) {
      // Decide in the same request (A-24). Provider failures are inputs and refer;
      // anything else leaves the case SUBMITTED for "Run decision", logged with IDs only.
      try {
        await this.caseDecisions.decide(id, actor, requestId);
      } catch (err) {
        const e = err instanceof Error ? err : new Error(String(err));
        if (err instanceof ConflictException) {
          // A concurrent "Run decision" decided it first: expected, not an error.
          this.logger.warn(`[${requestId}] decision skipped case=${id}: already decided`);
        } else {
          // IDs and the error's name only, plus the stack's frame lines (design D16),
          // so no value echoed into a message reaches the log.
          this.logger.error(`[${requestId}] decision failed case=${id}: ${e.name}`, stackWithoutMessage(e));
        }
      }
    }
    // Reloaded, so the body shows whatever is stored now (including a concurrent decision).
    return { created, view: await this.loadView(this.ds.manager, id) };
  }

  /** Creates the case and its first history entry once per officer and key, or finds the original (design D5 of add-loan-application). */
  private saveApplication(dto: CreateCaseDto, idempotencyKey: string, actor: Actor, requestId: string): Promise<{ created: boolean; id: string }> {
    return this.ds.transaction(async (m) => {
      if (!(await this.applicants.exists(dto.applicantId, m))) throw fieldError('applicantId', APPLICANT_MESSAGE);

      // ON CONFLICT DO NOTHING waits for a concurrent insert of the same key to
      // commit, then inserts nothing, so simultaneous repeats take the replay path.
      const inserted = (await m.query(
        `INSERT INTO loan_case (status, product_code, product_config_version, applicant_id, amount_centavos,
           tenor_months, declared_monthly_income_centavos, created_by, idempotency_key)
         VALUES ('SUBMITTED', $1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (created_by, idempotency_key) DO NOTHING
         RETURNING id`,
        [
          PRODUCT_CODE,
          PRODUCT_CONFIG_VERSION,
          dto.applicantId,
          dto.amountCentavos,
          dto.tenorMonths,
          dto.declaredMonthlyIncomeCentavos,
          actor.id,
          idempotencyKey,
        ],
      )) as { id: string }[];

      if (inserted.length === 1) {
        const id = inserted[0].id;
        await this.transitions.recordCreation(m, id, actor, requestId);
        return { created: true, id };
      }

      const existing = await m.findOneByOrFail(LoanCase, { createdBy: actor.id, idempotencyKey });
      const sameRequest =
        existing.applicantId === dto.applicantId &&
        existing.amountCentavos === dto.amountCentavos &&
        existing.tenorMonths === dto.tenorMonths &&
        existing.declaredMonthlyIncomeCentavos === dto.declaredMonthlyIncomeCentavos;
      if (!sameRequest) throw new UnprocessableEntityException(KEY_REUSED_DETAIL);
      return { created: false, id: existing.id };
    });
  }

  /**
   * The signed-in officer's own cases ("My applications"), or every case for the
   * testing account ("All cases", A-68); newest first. The route admits only
   * those two roles.
   */
  async listOwn(actor: Actor): Promise<CaseListItemView[]> {
    const rows = await this.ds.getRepository(LoanCase).find({
      where: actor.role === 'TEST_ADMIN' ? {} : { createdBy: actor.id },
      relations: { applicant: true },
      order: { createdAt: 'DESC', caseNumber: 'DESC' },
    });
    return rows.map((c) => ({
      id: c.id,
      reference: formatCaseReference(c.caseNumber),
      status: c.status,
      applicantName: c.applicant?.fullName ?? '',
      amountCentavos: c.amountCentavos,
      tenorMonths: c.tenorMonths,
      createdAt: c.createdAt.toISOString(),
    }));
  }

  /**
   * One case with its history, if the actor may see it (design D6). A case the
   * actor may not see gets exactly the missing-case 404 (A-19); server-side, that
   * refusal writes one warn line with IDs only, never applicant data or amounts.
   */
  async getVisible(id: string, actor: Actor, trace: Trace): Promise<CaseView> {
    await this.assertVisible(id, actor, trace);
    return this.loadView(this.ds.manager, id);
  }

  /**
   * "Run decision" (A-24): decides a case still SUBMITTED for an actor who may see
   * it; any other status gets 409 from CaseDecisionService and nothing changes.
   */
  async runDecision(id: string, actor: Actor, trace: Trace): Promise<CaseView> {
    await this.assertCreator(id, actor, trace);
    await this.caseDecisions.decide(id, actor, trace.requestId);
    return this.loadView(this.ds.manager, id);
  }

  /** Decide an outage referral again (X3). Creating officer only (A-54); 409 unless eligible. */
  async redecide(id: string, actor: Actor, trace: Trace): Promise<CaseView> {
    await this.assertCreator(id, actor, trace);
    await this.caseDecisions.redecide(id, actor, trace.requestId);
    return this.loadView(this.ds.manager, id);
  }

  /** The full case view as stored now (for actions in other modules, after their own visibility check). */
  view(id: string): Promise<CaseView> {
    return this.loadView(this.ds.manager, id);
  }

  /** 404 for a missing case and, identically, for one the actor may not see (A-19), with a warn line for the latter. */
  async assertVisible(id: string, actor: Actor, trace: Trace): Promise<LoanCase> {
    const c = await this.ds.getRepository(LoanCase).findOne({ where: { id } });
    if (!c) throw new NotFoundException(CASE_NOT_FOUND_DETAIL);
    // Only approvers' visibility depends on who decided the referral (add-referral-approval design D5).
    const decidedBy =
      actor.role === 'APPROVER' ? ((await this.ds.getRepository(ReferralDecision).findOne({ where: { caseId: id } }))?.decidedBy ?? null) : null;
    if (!canViewCase(actor, c, { decidedBy })) this.refuseCase(c.id, actor, trace);
    return c;
  }

  /**
   * The case's creator only (A-42, A-53, A-54): visible, then created by the
   * actor, else the same 404 and warn line as an invisible case. Explicit for
   * officer actions rather than relying on visibility, which may widen.
   */
  async assertCreator(id: string, actor: Actor, trace: Trace): Promise<void> {
    const c = await this.assertVisible(id, actor, trace);
    if (c.createdBy !== actor.id) this.refuseCase(c.id, actor, trace);
  }

  /** The missing-case 404 for an existing case, with one IDs-only warn line (non-negotiable 13). */
  refuseCase(caseId: string, actor: Actor, trace: Trace): never {
    const client = trace.clientRequestId ? ` client=${trace.clientRequestId}` : '';
    this.logger.warn(`[${trace.requestId}] ${trace.method} ${trace.route} case refused user=${actor.id} case=${caseId}${client}`);
    throw new NotFoundException(CASE_NOT_FOUND_DETAIL);
  }

  /** The full case view with applicant, creator, history (oldest first) and latest decision. */
  private async loadView(m: EntityManager, id: string): Promise<CaseView> {
    const c = await m.findOneOrFail(LoanCase, { where: { id }, relations: { applicant: true, creator: true } });
    const history = await m.find(CaseHistoryEntry, { where: { caseId: id }, relations: { actor: true }, order: { id: 'ASC' } });
    // Every decision, oldest first; the last is the case's decision, the rest were superseded (X3, design D7).
    const decisions = await m.find(DecisionRecord, { where: { caseId: id }, order: { decidedAt: 'ASC', id: 'ASC' } });
    const decision = decisions.at(-1) ?? null;
    return toCaseView(c, history, decisions, await loadReferralPart(m, c, decision), await loadBookingParts(m, c, decision));
  }
}

export function toCaseView(
  c: LoanCase,
  history: CaseHistoryEntry[],
  decisions: DecisionRecord[],
  referral: ReferralView | null,
  parts: CaseBookingParts,
): CaseView {
  if (!c.applicant || !c.creator) throw new Error('Case view needs its applicant and creator loaded.');
  return {
    id: c.id,
    reference: formatCaseReference(c.caseNumber),
    status: c.status,
    productCode: c.productCode,
    productConfigVersion: c.productConfigVersion,
    applicant: { id: c.applicant.id, fullName: c.applicant.fullName, birthDate: c.applicant.birthDate },
    amountCentavos: c.amountCentavos,
    tenorMonths: c.tenorMonths,
    declaredMonthlyIncomeCentavos: c.declaredMonthlyIncomeCentavos,
    createdBy: { id: c.creator.id, displayName: c.creator.displayName },
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    history: history.map((h) => {
      if (!h.actor) throw new Error('History view needs its actor loaded.');
      return {
        action: h.action,
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        actor: { id: h.actor.id, displayName: h.actor.displayName, role: h.actorRole },
        occurredAt: h.occurredAt.toISOString(),
        requestId: h.requestId,
      };
    }),
    decision: decisions.length > 0 ? toDecisionView(decisions[decisions.length - 1]) : null,
    earlierDecisions: decisions.slice(0, -1).map(toEarlierDecisionView),
    referral,
    ...parts,
  };
}
