import { describe, expect, it } from 'vitest';
import type { ApprovalQueueItem, BookingQueueItem, ReferralQueueItem } from './cases';
import { waitingWorkFor } from './notifications';

const MARCO = { id: 'u-marco' };
const ELLA = { id: 'u-ella' };

const booking = (id: string, stage: BookingQueueItem['stage'], preparedBy: BookingQueueItem['preparedBy'] = null): BookingQueueItem => ({
  id,
  reference: `PL-00000${id}`,
  status: stage === 'READY_TO_PREPARE' ? 'SIGNED' : stage === 'AWAITING_CHECK' ? 'PENDING_BOOKING_CHECK' : 'BOOKING_FAILED',
  stage,
  applicantName: 'Maria Santos',
  amountCentavos: 15_000_000,
  tenorMonths: 24,
  preparedBy,
  updatedAt: '2026-11-30T04:00:00.000Z',
});

describe('waiting work for the bell (A-84)', () => {
  it("R1: an operator's bell lists bookings to prepare and to check", () => {
    const work = waitingWorkFor(MARCO, 'bookings', [booking('1', 'READY_TO_PREPARE'), booking('2', 'AWAITING_CHECK', { id: ELLA.id, displayName: 'Ella Reyes' })]);
    expect(work.count).toBe(2);
    expect(work.items.map((i) => [i.reference, i.text, i.href])).toEqual([
      ['PL-000001', 'Prepare booking', '/cases/1#booking'],
      ['PL-000002', 'Check booking', '/cases/2#booking'],
    ]);
    expect([work.queueHref, work.queueLabel]).toEqual(['/queues/bookings', 'Bookings']);
  });

  it('R5: the maker is not asked to check their own booking', () => {
    const queue = [booking('3', 'AWAITING_CHECK', { id: MARCO.id, displayName: 'Marco Bautista' })];
    expect(waitingWorkFor(MARCO, 'bookings', queue).count).toBe(0);
    const ella = waitingWorkFor(ELLA, 'bookings', queue);
    expect(ella.count).toBe(1);
    expect(ella.items[0].text).toBe('Check booking');
  });

  it('R1: officers and approvers see their own waiting work', () => {
    const referral: ReferralQueueItem = { id: 'r1', reference: 'PL-000010', applicantName: 'Joel Reyes', amountCentavos: 20_000_000, tenorMonths: 36, reasons: [], decidedAt: '2026-11-30T04:00:00.000Z' };
    const paolo = waitingWorkFor({ id: 'u-paolo' }, 'referrals', [referral]);
    expect(paolo.items).toEqual([{ caseId: 'r1', reference: 'PL-000010', applicantName: 'Joel Reyes', text: 'Recommend a decision', href: '/cases/r1#referral' }]);

    const approval = (id: string, approvable: boolean): ApprovalQueueItem => ({
      id,
      reference: `PL-00002${id}`,
      applicantName: 'Maria Santos',
      requested: { amountCentavos: 40_000_000, tenorMonths: 24 },
      recommendation: { kind: 'APPROVE_AS_REQUESTED', amountCentavos: null, tenorMonths: null, overrideReason: null, recommendedBy: { id: 'u-paolo', displayName: 'Paolo Tan' }, recommendedAt: '2026-11-30T04:00:00.000Z' },
      score: 726,
      grade: 'B',
      approvable,
      notApprovableReason: approvable ? null : 'ABOVE_AUTHORITY',
    } as ApprovalQueueItem);
    const jose = waitingWorkFor({ id: 'u-jose' }, 'approvals', [approval('1', false), approval('2', true)]);
    expect(jose.items.map((i) => [i.text, i.href])).toEqual([
      ['Above your approval authority', '/cases/1#referral'],
      ['Approve or decline', '/cases/2#referral'],
    ]);
  });

  it('R1: each blocked approval gives its own reason, as the approvals queue does', () => {
    const blocked = (id: string, reason: string) =>
      ({ id, reference: `PL-0000${id}`, applicantName: 'Joel Reyes', approvable: false, notApprovableReason: reason }) as unknown as ApprovalQueueItem;
    const texts = waitingWorkFor({ id: 'u-jose' }, 'approvals', [
      blocked('31', 'DECLINE_RECOMMENDED'),
      blocked('32', 'NO_APPROVABLE_GRADE'),
      blocked('33', 'ABOVE_AUTHORITY'),
      blocked('34', 'GRADE_NOT_ALLOWED'),
    ]).items.map((i) => i.text);
    expect(texts).toEqual([
      'Decline only: the officer recommended decline',
      'Decline only: no approvable grade',
      'Above your approval authority',
      'Grade outside your approval grades',
    ]);
  });

  it('a case that cannot be approved never reads "Approve or decline", even with an unknown reason', () => {
    const odd = (reason: unknown) => ({ id: 'x', reference: 'PL-000099', applicantName: 'Joel Reyes', approvable: false, notApprovableReason: reason }) as unknown as ApprovalQueueItem;
    for (const reason of [null, 'SOME_NEW_REASON']) {
      expect(waitingWorkFor({ id: 'u-jose' }, 'approvals', [odd(reason)]).items[0].text).toBe('Cannot approve: decline or leave it for another approver');
    }
  });

  it('exceptions ask for a retry, and a check with no recorded maker is still listed', () => {
    const work = waitingWorkFor(MARCO, 'bookings', [booking('4', 'EXCEPTION'), booking('5', 'AWAITING_CHECK', null)]);
    expect(work.items.map((i) => i.text)).toEqual(['Retry needed', 'Check booking']);
  });
});
