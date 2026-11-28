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
 * The offer an approved case becomes (docs/domain.md §7, A-38, A-56): for an
 * auto-approved case, the case's amount and tenor at the monthly add-on rate
 * of the decision's grade; for an approved referral, the approver's approved
 * amount, tenor and grade (add-referral-approval design D7). Interest comes
 * from the money module. Null when neither applies.
 */
export function offerTermsFor(
  c: { amountCentavos: number; tenorMonths: number },
  decision: { outcome: string; grade: string | null } | null,
  referral: { outcome: string; amountCentavos: number | null; tenorMonths: number | null; grade: string | null } | null,
): OfferTerms | null {
  if (decision?.outcome === 'AUTO_APPROVED' && isRatedGrade(decision.grade)) return terms(c.amountCentavos, c.tenorMonths, decision.grade);
  if (
    decision?.outcome === 'REFERRED' &&
    referral?.outcome === 'APPROVED' &&
    referral.amountCentavos !== null &&
    referral.tenorMonths !== null &&
    isRatedGrade(referral.grade)
  ) {
    return terms(referral.amountCentavos, referral.tenorMonths, referral.grade);
  }
  return null;
}

function terms(amountCentavos: number, tenorMonths: number, grade: 'A' | 'B' | 'C'): OfferTerms {
  const monthlyRateBp = MONTHLY_RATE_BP_BY_GRADE[grade];
  const interestCentavos = addOnInterestCentavos(amountCentavos, monthlyRateBp, tenorMonths);
  return { amountCentavos, tenorMonths, grade, monthlyRateBp, interestCentavos, totalRepayableCentavos: amountCentavos + interestCentavos };
}
