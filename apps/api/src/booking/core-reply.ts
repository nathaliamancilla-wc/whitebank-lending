import type { BookedLoan, BookLoanRequest, Disbursed } from '@whitebank/contracts';
import { addOnInterestCentavos } from '../common/money';
import { isIsoInstant, isReference } from '../offers/offer-reply';

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const hasExactKeys = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).length === keys.length && keys.every((k) => Object.hasOwn(v, k));
const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/** A real calendar date `YYYY-MM-DD`. */
export function isIsoDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

const ROW_KEYS = ['installmentNumber', 'dueDate', 'principalCentavos', 'interestCentavos', 'totalCentavos'];
const LOAN_KEYS = ['simulated', 'accountNumber', 'bookingDate', 'principalCentavos', 'interestCentavos', 'totalCentavos', 'monthlyRateBp', 'tenorMonths', 'schedule'];

/**
 * Lending accepts a core booking only if it reconciles (add-booking design D7):
 * exact shape, echoes the request's principal, tenor and rate, interest equals
 * the add-on rule, total = principal + interest, `tenor` rows numbered 1..n
 * with ascending dates, each row's total = its parts, and the rows sum exactly.
 * Anything else is `malformed`: never stored, never booked.
 */
export function isBookedLoanFor(req: BookLoanRequest): (v: unknown) => v is BookedLoan {
  return (v: unknown): v is BookedLoan => {
    if (!isObject(v) || !hasExactKeys(v, LOAN_KEYS) || v.simulated !== true) return false;
    if (!isReference(v.accountNumber) || !isIsoDate(v.bookingDate)) return false;
    if (v.principalCentavos !== req.principalCentavos || v.tenorMonths !== req.tenorMonths || v.monthlyRateBp !== req.monthlyRateBp) return false;
    if (!isAmount(v.interestCentavos) || !isAmount(v.totalCentavos)) return false;
    if (v.interestCentavos !== addOnInterestCentavos(req.principalCentavos, req.monthlyRateBp, req.tenorMonths)) return false;
    if (v.totalCentavos !== req.principalCentavos + v.interestCentavos) return false;
    const rows = v.schedule;
    if (!Array.isArray(rows) || rows.length !== req.tenorMonths) return false;
    let principal = 0;
    let interest = 0;
    let previousDate = v.bookingDate;
    for (const [i, r] of rows.entries()) {
      if (!isObject(r) || !hasExactKeys(r, ROW_KEYS) || r.installmentNumber !== i + 1) return false;
      if (!isIsoDate(r.dueDate) || r.dueDate <= previousDate) return false;
      if (!isAmount(r.principalCentavos) || !isAmount(r.interestCentavos) || !isAmount(r.totalCentavos)) return false;
      if (r.totalCentavos !== r.principalCentavos + r.interestCentavos) return false;
      principal += r.principalCentavos;
      interest += r.interestCentavos;
      previousDate = r.dueDate;
    }
    return principal === req.principalCentavos && interest === v.interestCentavos;
  };
}

/** A usable disbursement reply for `amountCentavos` (design D7). */
export function isDisbursedFor(amountCentavos: number): (v: unknown) => v is Disbursed {
  return (v: unknown): v is Disbursed =>
    isObject(v) &&
    hasExactKeys(v, ['simulated', 'reference', 'amountCentavos', 'disbursedAt']) &&
    v.simulated === true &&
    isReference(v.reference) &&
    v.amountCentavos === amountCentavos &&
    isIsoInstant(v.disbursedAt);
}
