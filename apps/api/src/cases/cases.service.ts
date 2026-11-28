import { Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import { ApplicantsService } from '../applicants/applicants.service';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { fieldError } from '../common/field-error';
import { CaseHistoryEntry } from './case-history-entry.entity';
import { canViewCase } from './case-visibility';
import { CASE_NOT_FOUND_DETAIL, CaseTransitionService } from './case-transition.service';
import { type CaseListItemView, type CaseView, formatCaseReference } from './case.view';
import type { CreateCaseDto } from './dto/create-case.dto';
import { LoanCase } from './loan-case.entity';
import { APPLICANT_MESSAGE, PRODUCT_CODE, PRODUCT_CONFIG_VERSION } from './product';

export const KEY_REUSED_DETAIL = 'This Idempotency-Key was already used for a different application.';

type Actor = Pick<AuthenticatedUser, 'id' | 'role'>;

@Injectable()
export class CasesService {
  private readonly logger = new Logger(CasesService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly applicants: ApplicantsService,
    private readonly transitions: CaseTransitionService,
  ) {}

  /**
   * Saves a valid application as a SUBMITTED case with its first history entry,
   * in one transaction, exactly once per officer and idempotency key (design D5,
   * A-20). A repeat with the same body returns the original case
   * (`created: false`); a different body is refused with 422 and saves nothing.
   * The creator is the session user, never a body field (ADR-002 R6).
   */
  create(dto: CreateCaseDto, idempotencyKey: string, actor: Actor, requestId: string): Promise<{ created: boolean; view: CaseView }> {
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
        return { created: true, view: await this.loadView(m, id) };
      }

      const existing = await m.findOneByOrFail(LoanCase, { createdBy: actor.id, idempotencyKey });
      const sameRequest =
        existing.applicantId === dto.applicantId &&
        existing.amountCentavos === dto.amountCentavos &&
        existing.tenorMonths === dto.tenorMonths &&
        existing.declaredMonthlyIncomeCentavos === dto.declaredMonthlyIncomeCentavos;
      if (!sameRequest) throw new UnprocessableEntityException(KEY_REUSED_DETAIL);
      return { created: false, view: await this.loadView(m, existing.id) };
    });
  }

  /** The signed-in officer's own cases, newest first ("My applications"). */
  async listOwn(actor: Actor): Promise<CaseListItemView[]> {
    const rows = await this.ds.getRepository(LoanCase).find({
      where: { createdBy: actor.id },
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
  async getVisible(id: string, actor: Actor, trace: { requestId: string; method: string; route: string }): Promise<CaseView> {
    const c = await this.ds.getRepository(LoanCase).findOne({ where: { id }, relations: { applicant: true, creator: true } });
    if (!c) throw new NotFoundException(CASE_NOT_FOUND_DETAIL);
    if (!canViewCase(actor, c)) {
      this.logger.warn(`[${trace.requestId}] ${trace.method} ${trace.route} case refused user=${actor.id} case=${c.id}`);
      throw new NotFoundException(CASE_NOT_FOUND_DETAIL);
    }
    const history = await this.ds.getRepository(CaseHistoryEntry).find({
      where: { caseId: id },
      relations: { actor: true },
      order: { id: 'ASC' },
    });
    return toCaseView(c, history);
  }

  /** The full case view with applicant, creator and history (oldest first). */
  private async loadView(m: EntityManager, id: string): Promise<CaseView> {
    const c = await m.findOneOrFail(LoanCase, { where: { id }, relations: { applicant: true, creator: true } });
    const history = await m.find(CaseHistoryEntry, { where: { caseId: id }, relations: { actor: true }, order: { id: 'ASC' } });
    return toCaseView(c, history);
  }
}

export function toCaseView(c: LoanCase, history: CaseHistoryEntry[]): CaseView {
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
  };
}
