import { ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  CORE_BANKING_PORT,
  type CoreBankingPort,
  DISBURSEMENT_PORT,
  type DisbursementPort,
  type ProviderFailure,
} from '@whitebank/contracts';
import type { DataSource, EntityManager } from 'typeorm';
import type { CaseStatus } from '../cases/case-status';
import { CaseTransitionService } from '../cases/case-transition.service';
import type { LoanCase } from '../cases/loan-case.entity';
import { CORE_PRODUCT_CODE } from '../cases/product';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { callBounded, PROVIDER_TIMEOUT_MS } from '../common/bounded-call';
import { OfferAcceptance } from '../offers/offer-acceptance.entity';
import { type AttemptKind, BookingAttempt } from './booking-attempt.entity';
import { isBookedLoanFor, isDisbursedFor } from './core-reply';
import { Disbursement } from './disbursement.entity';
import { bookKey, disburseKey } from './keys';
import { LoanAccount } from './loan-account.entity';
import { LoanScheduleRow } from './loan-schedule-row.entity';

type Actor = Pick<AuthenticatedUser, 'id' | 'role'>;

/**
 * The two provider steps of a booking (add-booking design D5). Each runs with
 * the case row locked by the caller's transaction, calls its provider with the
 * case's server-derived key (bounded, design D6), and writes the records, the
 * attempt and the status change in that same transaction (non-negotiable 12).
 * A provider failure is recorded, never thrown; only an unexpected error
 * (outside the bounded call) rolls everything back.
 */
@Injectable()
export class BookingSteps {
  private readonly logger = new Logger(BookingSteps.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly transitions: CaseTransitionService,
    @Inject(CORE_BANKING_PORT) private readonly core: CoreBankingPort,
    @Inject(DISBURSEMENT_PORT) private readonly disbursement: DisbursementPort,
    @Inject(PROVIDER_TIMEOUT_MS) private readonly timeoutMs: number,
  ) {}

  /**
   * Books the signed offer in the core. `c` must be locked and in
   * PENDING_BOOKING_CHECK (just approved) or BOOKING_FAILED (a retry). Returns
   * the status the case is in afterwards.
   */
  async book(m: EntityManager, c: LoanCase, actor: Actor, requestId: string): Promise<CaseStatus> {
    const offer = await m.findOne(OfferAcceptance, { where: { caseId: c.id } });
    if (!offer) throw new ConflictException('This case has no signed offer to book.');
    const key = bookKey(c.id);
    const req = {
      idempotencyKey: key,
      caseId: c.id,
      coreProductCode: CORE_PRODUCT_CODE,
      principalCentavos: offer.amountCentavos,
      tenorMonths: offer.tenorMonths,
      monthlyRateBp: offer.monthlyRateBp,
    };
    const result = await callBounded((signal) => this.core.bookLoan(req, signal), isBookedLoanFor(req), this.timeoutMs);

    if (result.status === 'unavailable') {
      await this.attempt(m, c.id, 'BOOKING', key, result.reason, actor, requestId);
      this.logger.warn(`[${requestId}] booking failed case=${c.id} reason=${result.reason}`);
      if (c.status === 'PENDING_BOOKING_CHECK') {
        await this.transitions.apply(m, { caseId: c.id, to: 'BOOKING_FAILED', action: 'BOOKING_FAILED', actor, requestId });
        return 'BOOKING_FAILED';
      }
      return c.status; // a failed retry: no self-transition in §9; the attempt records it
    }

    const booked = result.response;
    const inserted = await m.insert(LoanAccount, {
      caseId: c.id,
      idempotencyKey: key,
      accountNumber: booked.accountNumber,
      principalCentavos: booked.principalCentavos,
      interestCentavos: booked.interestCentavos,
      totalCentavos: booked.totalCentavos,
      monthlyRateBp: booked.monthlyRateBp,
      tenorMonths: booked.tenorMonths,
      bookingDate: booked.bookingDate,
      requestId,
    });
    const accountId = (inserted.identifiers[0] as { id: string }).id;
    await m.insert(
      LoanScheduleRow,
      booked.schedule.map((r) => ({ loanAccountId: accountId, ...r })),
    );
    await this.attempt(m, c.id, 'BOOKING', key, null, actor, requestId);
    await this.transitions.apply(m, { caseId: c.id, to: 'BOOKED', action: 'LOAN_BOOKED', actor, requestId });
    return 'BOOKED';
  }

  /**
   * Disburses a booked case in its own transaction. Does nothing unless the
   * case, once locked, is BOOKED or DISBURSEMENT_FAILED (another request may
   * have disbursed it meanwhile).
   */
  async disburse(caseId: string, actor: Actor, requestId: string): Promise<void> {
    await this.ds.transaction(async (m) => {
      const c = await this.transitions.lock(m, caseId);
      if (c.status !== 'BOOKED' && c.status !== 'DISBURSEMENT_FAILED') return;
      const account = await m.findOneOrFail(LoanAccount, { where: { caseId } });
      const key = disburseKey(caseId);
      const result = await callBounded(
        (signal) => this.disbursement.disburse({ idempotencyKey: key, caseId, accountNumber: account.accountNumber, amountCentavos: account.principalCentavos }, signal),
        isDisbursedFor(account.principalCentavos),
        this.timeoutMs,
      );

      if (result.status === 'unavailable') {
        await this.attempt(m, caseId, 'DISBURSEMENT', key, result.reason, actor, requestId);
        this.logger.warn(`[${requestId}] disbursement failed case=${caseId} reason=${result.reason}`);
        if (c.status === 'BOOKED') {
          await this.transitions.apply(m, { caseId, to: 'DISBURSEMENT_FAILED', action: 'DISBURSEMENT_FAILED', actor, requestId });
        }
        return;
      }

      await m.insert(Disbursement, {
        caseId,
        loanAccountId: account.id,
        idempotencyKey: key,
        reference: result.response.reference,
        amountCentavos: result.response.amountCentavos,
        disbursedAt: new Date(result.response.disbursedAt),
        requestId,
      });
      await this.attempt(m, caseId, 'DISBURSEMENT', key, null, actor, requestId);
      await this.transitions.apply(m, { caseId, to: 'DISBURSED', action: 'LOAN_DISBURSED', actor, requestId });
    });
  }

  private async attempt(
    m: EntityManager,
    caseId: string,
    kind: AttemptKind,
    key: string,
    failure: ProviderFailure | null,
    actor: Actor,
    requestId: string,
  ): Promise<void> {
    await m.insert(BookingAttempt, {
      caseId,
      kind,
      idempotencyKey: key,
      outcome: failure ? 'FAILED' : 'SUCCEEDED',
      failureReason: failure,
      actorId: actor.id,
      actorRole: actor.role,
      requestId,
    });
  }
}
