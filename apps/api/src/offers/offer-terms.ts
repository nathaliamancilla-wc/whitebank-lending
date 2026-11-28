import { MONTHLY_RATE_BP_BY_GRADE } from '../cases/product';
import { addOnInterestCentavos } from '../common/money';

export interface OfferTerms {
  amountCentavos: number;
  tenorMonths: number;
  grade: 'A' | 'B' | 'C';
  monthlyRateBp: number;
  interestCentavos: number;
  totalRepayableCentavos: number;
}

const isRatedGrade = (g: string | null): g is 'A' | 'B' | 'C' => g === 'A' || g === 'B' || g === 'C';

/**
 * The offer an approved case becomes (docs/domain.md §7, A-38, add-booking
 * design D9): the case's amount and tenor at the monthly add-on rate of the
 * decision's grade, with interest from the money module. Null when there is no
 * approved decision with a rated grade (slice 5 adds approved referral terms).
 */
export function offerTermsFor(
  c: { amountCentavos: number; tenorMonths: number },
  decision: { outcome: string; grade: string | null } | null,
): OfferTerms | null {
  if (!decision || decision.outcome !== 'AUTO_APPROVED' || !isRatedGrade(decision.grade)) return null;
  const monthlyRateBp = MONTHLY_RATE_BP_BY_GRADE[decision.grade];
  const interestCentavos = addOnInterestCentavos(c.amountCentavos, monthlyRateBp, c.tenorMonths);
  return {
    amountCentavos: c.amountCentavos,
    tenorMonths: c.tenorMonths,
    grade: decision.grade,
    monthlyRateBp,
    interestCentavos,
    totalRepayableCentavos: c.amountCentavos + interestCentavos,
  };
}
