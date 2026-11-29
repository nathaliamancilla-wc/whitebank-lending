import { ConflictException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { computeChecklist, latestPreparation } from '../cases/case-booking.view';
import type { CaseStatus } from '../cases/case-status';
import { CaseTransitionService } from '../cases/case-transition.service';
import type { CaseView } from '../cases/case.view';
import { CasesService, type Trace } from '../cases/cases.service';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { ROLE_NOT_ALLOWED_DETAIL } from '../common/auth/messages';
import { DecisionRecord } from '../decision/decision-record.entity';
import { OfferAcceptance } from '../offers/offer-acceptance.entity';
import { BookingCheck } from './booking-check.entity';
import { BookingPreparation } from './booking-preparation.entity';
import { BookingSteps } from './booking-steps';
import { ReferralDecision } from '../referrals/referral-decision.entity';

export const MAKER_DETAIL = 'You prepared this booking, so another loan operations user must check it.';
export const NOT_SIGNED_DETAIL = 'Only a signed case can be prepared for booking.';
export const CHECKLIST_INCOMPLETE_DETAIL = 'The pre-booking checklist is not complete.';
export const NOT_AWAITING_CHECK_DETAIL = 'This case is not waiting for a booking check.';
export const NO_FAILED_BOOKING_DETAIL = 'This case has no failed booking to retry.';
export const NOT_BOOKED_DETAIL = 'This case has no booked loan to disburse.';

type Actor = Pick<AuthenticatedUser, 'id' | 'role'>;

/** Statuses after a booking was approved: a repeat must never book again (ADR-003 R5, A-44). */
const BOOKED_OR_LATER: ReadonlySet<CaseStatus> = new Set(['BOOKED', 'DISBURSED', 'DISBURSEMENT_FAILED']);

/**
 * Booking actions are loan operations work. The route guard already refuses
 * every other role; this re-check in the service keeps it so if a route's
 * roles ever widen, now that case visibility admits the testing account
 * (add-simulator-admin design D10; non-negotiables 1 and 2).
 */
function assertOperations(actor: Actor): void {
  if (actor.role !== 'LOAN_OPERATIONS') throw new ForbiddenException(ROLE_NOT_ALLOWED_DETAIL);
}

/**
 * Maker-checker booking (loan-booking spec, add-booking design D5). Every
 * action checks visibility, then locks the case row and re-checks its status
 * (and the maker rule) inside the transaction (ADR-003 R4). The acting user is
 * always the session user (non-negotiable 4); the maker is compared by stored
 * user ID (non-negotiable 3).
 */
@Injectable()
export class BookingService {
  private readonly logger = new Logger(BookingService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly cases: CasesService,
    private readonly transitions: CaseTransitionService,
    private readonly steps: BookingSteps,
  ) {}

  /** The maker prepares a signed case; the API re-checks the checklist from stored records (A-37). */
  async prepare(caseId: string, actor: Actor, trace: Trace): Promise<CaseView> {
    assertOperations(actor);
    await this.cases.assertVisible(caseId, actor, trace);
    await this.ds.transaction(async (m) => {
      const c = await this.transitions.lock(m, caseId);
      if (c.status !== 'SIGNED') throw new ConflictException(NOT_SIGNED_DETAIL);
      const decision = await m.findOne(DecisionRecord, { where: { caseId }, order: { decidedAt: 'DESC', id: 'DESC' } });
      const acceptance = await m.findOne(OfferAcceptance, { where: { caseId } });
      const referral = await m.findOne(ReferralDecision, { where: { caseId } });
      const checklist = computeChecklist(decision, referral, acceptance);
      if (!checklist.every((i) => i.passed)) throw new ConflictException(CHECKLIST_INCOMPLETE_DETAIL);
      await m.insert(BookingPreparation, { caseId, preparedBy: actor.id, checklist, requestId: trace.requestId });
      await this.transitions.apply(m, { caseId, to: 'PENDING_BOOKING_CHECK', action: 'BOOKING_PREPARED', actor, requestId: trace.requestId });
    });
    return this.cases.view(caseId);
  }

  /** A checker other than the maker rejects a prepared booking with a reason (A-41); back to Signed. */
  async reject(caseId: string, reason: string, actor: Actor, trace: Trace): Promise<CaseView> {
    assertOperations(actor);
    await this.cases.assertVisible(caseId, actor, trace);
    await this.ds.transaction(async (m) => {
      const c = await this.transitions.lock(m, caseId);
      if (c.status !== 'PENDING_BOOKING_CHECK') throw new ConflictException(NOT_AWAITING_CHECK_DETAIL);
      const prep = await latestPreparation(m, caseId);
      if (!prep) throw new ConflictException(NOT_AWAITING_CHECK_DETAIL);
      this.refuseMaker(prep, actor, trace, caseId);
      await m.insert(BookingCheck, {
        preparationId: prep.id,
        caseId,
        preparedBy: prep.preparedBy,
        checkedBy: actor.id,
        outcome: 'REJECTED',
        reason: reason.trim(),
        requestId: trace.requestId,
      });
      await this.transitions.apply(m, { caseId, to: 'SIGNED', action: 'BOOKING_REJECTED', actor, requestId: trace.requestId });
    });
    return this.cases.view(caseId);
  }

  /**
   * A checker other than the maker approves: book in the core, then disburse
   * (A-39). On BOOKED the booking is never repeated, only the disbursement is
   * completed (A-44); on DISBURSED or DISBURSEMENT_FAILED nothing is created.
   */
  async approve(caseId: string, actor: Actor, trace: Trace): Promise<CaseView> {
    assertOperations(actor);
    await this.cases.assertVisible(caseId, actor, trace);
    const after = await this.ds.transaction(async (m) => {
      const c = await this.transitions.lock(m, caseId);
      const prep = await latestPreparation(m, caseId);
      if (prep && (c.status === 'PENDING_BOOKING_CHECK' || BOOKED_OR_LATER.has(c.status))) this.refuseMaker(prep, actor, trace, caseId);
      if (BOOKED_OR_LATER.has(c.status)) return c.status;
      if (c.status !== 'PENDING_BOOKING_CHECK' || !prep) throw new ConflictException(NOT_AWAITING_CHECK_DETAIL);
      await m.insert(BookingCheck, {
        preparationId: prep.id,
        caseId,
        preparedBy: prep.preparedBy,
        checkedBy: actor.id,
        outcome: 'APPROVED',
        reason: null,
        requestId: trace.requestId,
      });
      return this.steps.book(m, c, actor, trace.requestId);
    });
    if (after === 'BOOKED') await this.steps.disburse(caseId, actor, trace.requestId);
    return this.cases.view(caseId);
  }

  /** Any loan operations user, the maker included (A-35), retries a failed booking with the same key. */
  async retryBooking(caseId: string, actor: Actor, trace: Trace): Promise<CaseView> {
    assertOperations(actor);
    await this.cases.assertVisible(caseId, actor, trace);
    const after = await this.ds.transaction(async (m) => {
      const c = await this.transitions.lock(m, caseId);
      if (BOOKED_OR_LATER.has(c.status)) return c.status;
      if (c.status !== 'BOOKING_FAILED') throw new ConflictException(NO_FAILED_BOOKING_DETAIL);
      return this.steps.book(m, c, actor, trace.requestId);
    });
    if (after === 'BOOKED') await this.steps.disburse(caseId, actor, trace.requestId);
    return this.cases.view(caseId);
  }

  /** Any loan operations user retries the disbursement of a booked case with the same key (A-35). */
  async retryDisbursement(caseId: string, actor: Actor, trace: Trace): Promise<CaseView> {
    assertOperations(actor);
    await this.cases.assertVisible(caseId, actor, trace);
    const status = await this.ds.transaction(async (m) => (await this.transitions.lock(m, caseId)).status);
    if (status !== 'BOOKED' && status !== 'DISBURSEMENT_FAILED' && status !== 'DISBURSED') throw new ConflictException(NOT_BOOKED_DETAIL);
    // The step locks again and re-checks: a concurrent request may have disbursed it.
    await this.steps.disburse(caseId, actor, trace.requestId);
    return this.cases.view(caseId);
  }

  /** 403 for the user who prepared the current booking (R5), with an IDs-only warn line (non-negotiable 13). */
  private refuseMaker(prep: BookingPreparation, actor: Actor, trace: Trace, caseId: string): void {
    if (prep.preparedBy !== actor.id) return;
    this.logger.warn(`[${trace.requestId}] ${trace.method} ${trace.route} maker refused user=${actor.id} case=${caseId}`);
    throw new ForbiddenException(MAKER_DETAIL);
  }
}
