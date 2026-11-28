import type { BookedLoan, BookLoanRequest } from '@whitebank/contracts';
import { addOnInterestCentavos, addOnScheduleAmounts } from '../common/money';
import { isBookedLoanFor, isDisbursedFor, isIsoDate } from './core-reply';

const req: BookLoanRequest = { idempotencyKey: 'book-c', caseId: 'c', coreProductCode: 'CORE-PL-01', principalCentavos: 10_000_100, tenorMonths: 7, monthlyRateBp: 120 };

function validReply(): BookedLoan {
  const interest = addOnInterestCentavos(req.principalCentavos, req.monthlyRateBp, req.tenorMonths);
  const rows = addOnScheduleAmounts(req.principalCentavos, interest, req.tenorMonths);
  return {
    simulated: true,
    accountNumber: 'SIM-PL-ABCDEF0123',
    bookingDate: '2027-01-31',
    principalCentavos: req.principalCentavos,
    interestCentavos: interest,
    totalCentavos: req.principalCentavos + interest,
    monthlyRateBp: 120,
    tenorMonths: 7,
    schedule: rows.map((r, i) => ({ installmentNumber: i + 1, dueDate: `2027-${String(i + 2).padStart(2, '0')}-28`, ...r })),
  };
}

describe('core reply checks (add-booking design D7)', () => {
  const check = isBookedLoanFor(req);

  it('accepts a reply that reconciles', () => {
    expect(check(validReply())).toBe(true);
  });

  it('refuses a reply that does not reconcile or has the wrong shape', () => {
    const bad: ((r: BookedLoan & Record<string, unknown>) => void)[] = [
      (r) => (r.principalCentavos += 100),
      (r) => (r.monthlyRateBp = 140),
      (r) => (r.interestCentavos += 1),
      (r) => (r.totalCentavos += 1),
      (r) => r.schedule.pop(),
      (r) => (r.schedule[6].principalCentavos += 1),
      (r) => (r.schedule[6].totalCentavos += 1),
      (r) => ([r.schedule[1].dueDate, r.schedule[2].dueDate] = [r.schedule[2].dueDate, r.schedule[1].dueDate]),
      (r) => (r.schedule[0].dueDate = '2027-01-31'), // not after the booking date
      (r) => (r.schedule[3].installmentNumber = 9),
      (r) => (r.extra = 1),
      (r) => (r.schedule[0].principalCentavos = Number.MAX_SAFE_INTEGER + 2),
      (r) => (r.schedule[0].interestCentavos = 0.5),
      (r) => (r.accountNumber = 'x'.repeat(65)),
      (r) => (r.bookingDate = '2027-02-30'),
      (r) => ((r as { simulated: unknown }).simulated = false),
    ];
    for (const mutate of bad) {
      const r = validReply() as BookedLoan & Record<string, unknown>;
      mutate(r);
      expect(check(r)).toBe(false);
    }
    expect(check(null)).toBe(false);
    expect(check([])).toBe(false);
  });

  it('checks disbursement replies against the principal', () => {
    const ok = { simulated: true, reference: 'SIM-DSB-0123456789', amountCentavos: 100, disbursedAt: '2026-11-28T10:00:00.000Z' };
    expect(isDisbursedFor(100)(ok)).toBe(true);
    expect(isDisbursedFor(101)(ok)).toBe(false);
    expect(isDisbursedFor(100)({ ...ok, disbursedAt: 'yesterday' })).toBe(false);
    expect(isDisbursedFor(100)({ ...ok, extra: true })).toBe(false);
  });

  it('isIsoDate accepts real calendar dates only', () => {
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2027-02-29')).toBe(false);
    expect(isIsoDate('2027-1-01')).toBe(false);
  });
});
