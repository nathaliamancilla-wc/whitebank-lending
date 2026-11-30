import type { ProviderFailure } from '@whitebank/contracts';
import type { EntityManager } from 'typeorm';
import { BookingAttempt, type AttemptKind, type AttemptOutcome } from '../booking/booking-attempt.entity';
import { BookingCheck, type BookingCheckOutcome } from '../booking/booking-check.entity';
import { BookingPreparation } from '../booking/booking-preparation.entity';
import { CHECKLIST_KEYS, CHECKLIST_LABELS, type ChecklistItem } from '../booking/checklist';
import { Disbursement } from '../booking/disbursement.entity';
import { LoanAccount } from '../booking/loan-account.entity';
import { LoanScheduleRow } from '../booking/loan-schedule-row.entity';
import type { DecisionRecord } from '../decision/decision-record.entity';
import { OfferAcceptance } from '../offers/offer-acceptance.entity';
import { ReferralDecision } from '../referrals/referral-decision.entity';
import { offerInstallments, type OfferInstallments, offerTermsFor, type OfferTerms } from '../offers/offer-terms';
import { StaffUser } from '../users/staff-user.entity';
import type { StaffRole } from '../users/staff-role';
import type { CaseStatus } from './case-status';
import type { LoanCase } from './loan-case.entity';

type Person = { id: string; displayName: string };

/** The offer (loan-offers spec) with its estimated installments (A-86). Money in centavos, rate in basis points. */
export interface OfferView extends OfferTerms, OfferInstallments {
  /** Set once the simulated borrower accepted and e-signed. */
  acceptance: { envelopeId: string; signedAt: string; recordedBy: Person; simulated: true } | null;
}

/** The current (latest) booking preparation and its check, if any (loan-booking spec). */
export interface BookingView {
  preparedBy: Person;
  preparedAt: string;
  checklist: ChecklistItem[];
  check: { checkedBy: Person; outcome: BookingCheckOutcome; reason: string | null; checkedAt: string } | null;
}

export interface LoanAccountView {
  accountNumber: string;
  principalCentavos: number;
  interestCentavos: number;
  totalCentavos: number;
  monthlyRateBp: number;
  tenorMonths: number;
  bookingDate: string;
  schedule: { installmentNumber: number; dueDate: string; principalCentavos: number; interestCentavos: number; totalCentavos: number }[];
  simulated: true;
}

export interface DisbursementView {
  reference: string;
  amountCentavos: number;
  disbursedAt: string;
  simulated: true;
}

export interface BookingAttemptView {
  kind: AttemptKind;
  outcome: AttemptOutcome;
  failureReason: ProviderFailure | null;
  idempotencyKey: string;
  actor: Person & { role: StaffRole };
  requestId: string;
  attemptedAt: string;
}

export interface CaseBookingParts {
  offer: OfferView | null;
  bookingChecklist: ChecklistItem[] | null;
  booking: BookingView | null;
  loanAccount: LoanAccountView | null;
  disbursement: DisbursementView | null;
  bookingAttempts: BookingAttemptView[];
}

/** Statuses before Approved have no offer and no checklist. */
const BEFORE_APPROVED: ReadonlySet<CaseStatus> = new Set(['SUBMITTED', 'AUTO_DECLINED', 'REFERRED', 'PENDING_APPROVAL', 'DECLINED']);

/**
 * The pre-booking checklist as the API sees it (add-booking design D9, A-37),
 * computed from stored records only, never from a request.
 */
export function computeChecklist(
  decision: DecisionRecord | null,
  referral: ReferralDecision | null,
  acceptance: OfferAcceptance | null,
): ChecklistItem[] {
  const passed = {
    // An automated approval, or an approver's approval of a referral (add-referral-approval design D7).
    decisionComplete: decision?.outcome === 'AUTO_APPROVED' || (decision?.outcome === 'REFERRED' && referral?.outcome === 'APPROVED'),
    offerAccepted: acceptance !== null,
    documentsSigned: acceptance !== null && acceptance.envelopeId.length > 0 && acceptance.signedAt instanceof Date,
  };
  return CHECKLIST_KEYS.map((key) => ({ key, label: CHECKLIST_LABELS[key], passed: passed[key] }));
}

/** The latest preparation of a case, with its maker. */
export function latestPreparation(m: EntityManager, caseId: string): Promise<BookingPreparation | null> {
  return m.findOne(BookingPreparation, { where: { caseId }, relations: { maker: true }, order: { preparedAt: 'DESC', id: 'DESC' } });
}

const person = (u: StaffUser | undefined): Person => {
  if (!u) throw new Error('Booking view needs its staff users loaded.');
  return { id: u.id, displayName: u.displayName };
};

/** Offer, checklist, booking, account, schedule, disbursement and attempts of a case (case-lifecycle "View a case"). */
export async function loadBookingParts(m: EntityManager, c: LoanCase, decision: DecisionRecord | null): Promise<CaseBookingParts> {
  const acceptance = await m.findOne(OfferAcceptance, { where: { caseId: c.id } });
  const referral = await m.findOne(ReferralDecision, { where: { caseId: c.id } });
  const beforeApproved = BEFORE_APPROVED.has(c.status);

  let offer: OfferView | null = null;
  if (acceptance) {
    const recorder = await m.findOneOrFail(StaffUser, { where: { id: acceptance.recordedBy } });
    offer = {
      amountCentavos: acceptance.amountCentavos,
      tenorMonths: acceptance.tenorMonths,
      grade: acceptance.grade as OfferTerms['grade'],
      monthlyRateBp: acceptance.monthlyRateBp,
      interestCentavos: acceptance.interestCentavos,
      totalRepayableCentavos: acceptance.totalRepayableCentavos,
      ...offerInstallments(acceptance.amountCentavos, acceptance.interestCentavos, acceptance.tenorMonths),
      acceptance: { envelopeId: acceptance.envelopeId, signedAt: acceptance.signedAt.toISOString(), recordedBy: person(recorder), simulated: true },
    };
  } else if (!beforeApproved) {
    const terms = offerTermsFor(c, decision, referral);
    offer = terms ? { ...terms, ...offerInstallments(terms.amountCentavos, terms.interestCentavos, terms.tenorMonths), acceptance: null } : null;
  }

  const prep = await latestPreparation(m, c.id);
  let booking: BookingView | null = null;
  if (prep) {
    const check = await m.findOne(BookingCheck, { where: { preparationId: prep.id }, relations: { checker: true } });
    booking = {
      preparedBy: person(prep.maker),
      preparedAt: prep.preparedAt.toISOString(),
      checklist: prep.checklist,
      check: check ? { checkedBy: person(check.checker), outcome: check.outcome, reason: check.reason, checkedAt: check.checkedAt.toISOString() } : null,
    };
  }

  const account = await m.findOne(LoanAccount, { where: { caseId: c.id } });
  let loanAccount: LoanAccountView | null = null;
  if (account) {
    const rows = await m.find(LoanScheduleRow, { where: { loanAccountId: account.id }, order: { installmentNumber: 'ASC' } });
    loanAccount = {
      accountNumber: account.accountNumber,
      principalCentavos: account.principalCentavos,
      interestCentavos: account.interestCentavos,
      totalCentavos: account.totalCentavos,
      monthlyRateBp: account.monthlyRateBp,
      tenorMonths: account.tenorMonths,
      bookingDate: account.bookingDate,
      schedule: rows.map((r) => ({
        installmentNumber: r.installmentNumber,
        dueDate: r.dueDate,
        principalCentavos: r.principalCentavos,
        interestCentavos: r.interestCentavos,
        totalCentavos: r.totalCentavos,
      })),
      simulated: true,
    };
  }

  const d = await m.findOne(Disbursement, { where: { caseId: c.id } });
  const attempts = await m.find(BookingAttempt, { where: { caseId: c.id }, relations: { actor: true }, order: { id: 'ASC' } });

  return {
    offer,
    bookingChecklist: beforeApproved ? null : computeChecklist(decision, referral, acceptance),
    booking,
    loanAccount,
    disbursement: d ? { reference: d.reference, amountCentavos: d.amountCentavos, disbursedAt: d.disbursedAt.toISOString(), simulated: true } : null,
    bookingAttempts: attempts.map((a) => ({
      kind: a.kind,
      outcome: a.outcome,
      failureReason: a.failureReason,
      idempotencyKey: a.idempotencyKey,
      actor: { ...person(a.actor), role: a.actorRole },
      requestId: a.requestId,
      attemptedAt: a.attemptedAt.toISOString(),
    })),
  };
}
