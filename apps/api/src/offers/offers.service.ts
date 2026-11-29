import { ConflictException, Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { E_SIGNATURE_PORT, type ESignaturePort } from '@whitebank/contracts';
import type { DataSource } from 'typeorm';
import { CaseTransitionService } from '../cases/case-transition.service';
import type { CaseView } from '../cases/case.view';
import { CasesService, type Trace } from '../cases/cases.service';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { callBounded, PROVIDER_TIMEOUT_MS } from '../common/bounded-call';
import { DecisionRecord } from '../decision/decision-record.entity';
import { ReferralDecision } from '../referrals/referral-decision.entity';
import { OfferAcceptance } from './offer-acceptance.entity';
import { isOfferSigned } from './offer-reply';
import { offerTermsFor } from './offer-terms';

export const NOT_AWAITING_BORROWER_DETAIL = 'This case is not waiting for the borrower’s answer to an offer.';
export const ESIGN_UNAVAILABLE_DETAIL = 'The e-signature service is unavailable. Try again.';

type Actor = Pick<AuthenticatedUser, 'id' | 'role'>;

/** The server-derived e-signature key for a case (ADR-003 R1 style; design D7). */
export const esignKey = (caseId: string): string => `esign-${caseId}`;

/**
 * The simulated borrower's answer to an offer (loan-offers spec, A-01, A-42).
 * Visibility first (only the creating officer sees the case), then one
 * transaction holding the case row lock across the e-signature call
 * (add-booking design D5), so the signature, the stored terms, the status
 * change and its history commit together or not at all.
 */
@Injectable()
export class OffersService {
  private readonly logger = new Logger(OffersService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly cases: CasesService,
    private readonly transitions: CaseTransitionService,
    @Inject(E_SIGNATURE_PORT) private readonly esign: ESignaturePort,
    @Inject(PROVIDER_TIMEOUT_MS) private readonly timeoutMs: number,
  ) {}

  async accept(caseId: string, actor: Actor, trace: Trace): Promise<CaseView> {
    await this.cases.assertCreator(caseId, actor, trace);
    await this.ds.transaction(async (m) => {
      const c = await this.transitions.lock(m, caseId);
      if (c.status !== 'APPROVED') throw new ConflictException(NOT_AWAITING_BORROWER_DETAIL);
      const decision = await m.findOne(DecisionRecord, { where: { caseId }, order: { decidedAt: 'DESC', id: 'DESC' } });
      const referral = await m.findOne(ReferralDecision, { where: { caseId } });
      const terms = offerTermsFor(c, decision, referral);
      if (!terms) throw new ConflictException(NOT_AWAITING_BORROWER_DETAIL);

      const key = esignKey(caseId);
      const signed = await callBounded(
        (signal) => this.esign.signOffer({ idempotencyKey: key, caseId, amountCentavos: terms.amountCentavos, tenorMonths: terms.tenorMonths, monthlyRateBp: terms.monthlyRateBp }, signal),
        isOfferSigned,
        this.timeoutMs,
      );
      if (signed.status === 'unavailable') {
        // IDs and the failure kind only (non-negotiable 13). Nothing was written.
        this.logger.warn(`[${trace.requestId}] e-signature unavailable case=${caseId} reason=${signed.reason}`);
        throw new ServiceUnavailableException(ESIGN_UNAVAILABLE_DETAIL);
      }

      await m.insert(OfferAcceptance, {
        caseId,
        ...terms,
        esignKey: key,
        envelopeId: signed.response.envelopeId,
        signedAt: new Date(signed.response.signedAt),
        recordedBy: actor.id,
        requestId: trace.requestId,
      });
      await this.transitions.apply(m, { caseId, to: 'SIGNED', action: 'OFFER_ACCEPTED_AND_SIGNED', actor, requestId: trace.requestId });
    });
    return this.cases.view(caseId);
  }

  async decline(caseId: string, actor: Actor, trace: Trace): Promise<CaseView> {
    await this.cases.assertCreator(caseId, actor, trace);
    await this.ds.transaction(async (m) => {
      const c = await this.transitions.lock(m, caseId);
      if (c.status !== 'APPROVED') throw new ConflictException(NOT_AWAITING_BORROWER_DETAIL);
      await this.transitions.apply(m, { caseId, to: 'OFFER_DECLINED', action: 'OFFER_DECLINED', actor, requestId: trace.requestId });
    });
    return this.cases.view(caseId);
  }
}
