import { describe, expect, it } from 'vitest';
import type { ApprovalQueueItem, BookingQueueItem, ReferralQueueItem } from './cases';
import { waitingWorkFor } from './notifications';

const MARCO = { id: 'u-marco' };
const ELLA = { id: 'u-ella' };

const booking = (id: string, stage: BookingQueueItem['stage'], preparedBy: BookingQueueItem['preparedBy'] = null, status?: BookingQueueItem['status']): BookingQueueItem => ({
  id,
  reference: `PL-00000${id}`,
  status: status ?? (stage === 'READY_TO_PREPARE' ? 'SIGNED' : stage === 'AWAITING_CHECK' ? 'PENDING_BOOKING_CHECK' : 'BOOKING_FAILED'),
  stage,
  applicantName: 'Ana Dizon',
  amountCentavos: 6_000_000,
  tenorMonths: 12,
  preparedBy,
  updatedAt: '2026-11-30T04:00:00.000Z',
});

/** An approval item with every field the bell reads. `amountCentavos` on the recommendation is set only for a counter-offer. */
const approval = (id: string, approvable: boolean, reason: unknown = null, counterCentavos: number | null = null): ApprovalQueueItem =>
  ({
    id,
    reference: `PL-00002${id}`,
    applicantName: 'Maria Santos',
    requested: { amountCentavos: 40_000_000, tenorMonths: 24 },
    recommendation: {
      kind: counterCentavos ? 'COUNTER_OFFER' : 'APPROVE_AS_REQUESTED',
      amountCentavos: counterCentavos,
      tenorMonths: counterCentavos ? 36 : null,
      overrideReason: null,
      recommendedBy: { id: 'u-paolo', displayName: 'Paolo Tan' },
      recommendedAt: '2026-11-30T04:00:00.000Z',
    },
    score: 726,
    grade: 'B',
    approvable,
    notApprovableReason: reason,
  }) as ApprovalQueueItem;

describe('waiting work for the bell (A-84, A-87)', () => {
  it("R1: an operator's bell lists bookings to prepare and to check", () => {
    const work = waitingWorkFor(MARCO, 'bookings', [booking('1', 'READY_TO_PREPARE'), booking('2', 'AWAITING_CHECK', { id: ELLA.id, displayName: 'Ella Reyes' })]);
    expect(work.count).toBe(2);
    expect(work.items.map((i) => [i.reference, i.kind, i.text, i.href])).toEqual([
      ['PL-000001', 'prepare', "Ana Dizon's ₱60,000.00 loan is signed. Prepare its booking.", '/cases/1#booking'],
      ['PL-000002', 'check', "Ana Dizon's ₱60,000.00 booking was prepared by Ella Reyes and is waiting for your check.", '/cases/2#booking'],
    ]);
    expect([work.queueHref, work.queueLabel]).toEqual(['/queues/bookings', 'Bookings']);
  });

  it('R5: the maker is not asked to check their own booking', () => {
    const queue = [booking('3', 'AWAITING_CHECK', { id: MARCO.id, displayName: 'Marco Bautista' })];
    expect(waitingWorkFor(MARCO, 'bookings', queue).count).toBe(0);
    const ella = waitingWorkFor(ELLA, 'bookings', queue);
    expect(ella.count).toBe(1);
    expect(ella.items[0].text).toEqual("Ana Dizon's ₱60,000.00 booking was prepared by Marco Bautista and is waiting for your check.");
  });

  it('R1: officers and approvers see their own waiting work', () => {
    const referral: ReferralQueueItem = { id: 'r1', reference: 'PL-000010', applicantName: 'Joel Reyes', amountCentavos: 20_000_000, tenorMonths: 36, reasons: [], decidedAt: '2026-11-30T04:00:00.000Z' };
    const paolo = waitingWorkFor({ id: 'u-paolo' }, 'referrals', [referral]);
    expect(paolo.items).toEqual([
      { caseId: 'r1', reference: 'PL-000010', applicantName: 'Joel Reyes', kind: 'recommend', text: "Joel Reyes's ₱200,000.00 application was referred to you. Recommend a decision.", href: '/cases/r1#referral' },
    ]);

    const jose = waitingWorkFor({ id: 'u-jose' }, 'approvals', [approval('1', false, 'ABOVE_AUTHORITY'), approval('2', true), approval('3', true, null, 12_000_000)]);
    expect(jose.items.map((i) => [i.kind, i.text, i.href])).toEqual([
      ['decline-only', "Maria Santos's ₱400,000.00 loan is above your approval authority. Another approver can approve it, or you can decline it.", '/cases/1#referral'],
      ['approve', "Maria Santos's ₱400,000.00 loan is waiting for your approval or decline.", '/cases/2#referral'],
      // A counter-offer is decided at its own amount.
      ['approve', "Maria Santos's ₱120,000.00 loan is waiting for your approval or decline.", '/cases/3#referral'],
    ]);
  });

  it('R1: each blocked approval gives its own reason, as a sentence', () => {
    const texts = waitingWorkFor({ id: 'u-jose' }, 'approvals', [
      approval('31', false, 'DECLINE_RECOMMENDED'),
      approval('32', false, 'NO_APPROVABLE_GRADE'),
      approval('33', false, 'ABOVE_AUTHORITY'),
      approval('34', false, 'GRADE_NOT_ALLOWED'),
    ]).items.map((i) => i.text);
    expect(texts).toEqual([
      "The officer recommended declining Maria Santos's ₱400,000.00 loan. You can decline it.",
      "Maria Santos's ₱400,000.00 loan has no approvable grade, so it can only be declined.",
      "Maria Santos's ₱400,000.00 loan is above your approval authority. Another approver can approve it, or you can decline it.",
      "Maria Santos's ₱400,000.00 loan has a grade you cannot approve. Another approver can approve it, or you can decline it.",
    ]);
  });

  it('R1: a case that cannot be approved never reads as approvable, even with an unknown reason', () => {
    for (const reason of [null, 'SOME_NEW_REASON']) {
      const [item] = waitingWorkFor({ id: 'u-jose' }, 'approvals', [approval('99', false, reason)]).items;
      expect([item.kind, item.text]).toEqual(['decline-only', "You cannot approve Maria Santos's ₱400,000.00 loan. You can decline it."]);
    }
  });

  it('R1: exceptions ask for the right retry, and a check with no recorded maker is still listed', () => {
    const work = waitingWorkFor(MARCO, 'bookings', [
      booking('4', 'EXCEPTION', null, 'BOOKING_FAILED'),
      booking('5', 'EXCEPTION', null, 'BOOKED'),
      booking('6', 'EXCEPTION', null, 'DISBURSEMENT_FAILED'),
      booking('7', 'AWAITING_CHECK', null),
    ]);
    expect(work.items.map((i) => [i.kind, i.text])).toEqual([
      ['retry', "Booking Ana Dizon's ₱60,000.00 loan failed at the simulated core. Retry the booking."],
      ['retry', "Ana Dizon's ₱60,000.00 loan is booked but not paid out yet. Retry the payout."],
      ['retry', "Paying out Ana Dizon's ₱60,000.00 loan failed. Retry the payout."],
      ['check', "Ana Dizon's ₱60,000.00 booking is waiting for your check."],
    ]);
  });
});
