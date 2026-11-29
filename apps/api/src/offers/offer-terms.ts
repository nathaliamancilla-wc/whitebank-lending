import { monthlyRateBp as rateFor } from '../cases/product';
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
 * amount, tenor and grade (add-referral-approval design D7), at the rates of
 * the case's product configuration version (align-with-brief D4). Interest
 * comes from the money module, standing in for the core's quote (ADR-001 R8). Null when neither applies.
 */
export function offerTermsFor(
  c: { amountCentavos: number; tenorMonths: number; productConfigVersion: string },
  decision: { outcome: string; grade: string | null } | null,
  referral: { outcome: string; amountCentavos: number | null; tenorMonths: number | null; grade: string | null } | null,
): OfferTerms | null {
  if (decision?.outcome === 'AUTO_APPROVED' && isRatedGrade(decision.grade)) return terms(c.productConfigVersion, c.amountCentavos, c.tenorMonths, decision.grade);
  if (
    decision?.outcome === 'REFERRED' &&
    referral?.outcome === 'APPROVED' &&
    referral.amountCentavos !== null &&
    referral.tenorMonths !== null &&
    isRatedGrade(referral.grade)
  ) {
    return terms(c.productConfigVersion, referral.amountCentavos, referral.tenorMonths, referral.grade);
  }
  return null;
}

function terms(productConfigVersion: string, amountCentavos: number, tenorMonths: number, grade: 'A' | 'B' | 'C'): OfferTerms {
  const monthlyRateBp = rateFor(productConfigVersion, grade);
  const interestCentavos = addOnInterestCentavos(amountCentavos, monthlyRateBp, tenorMonths);
  return { amountCentavos, tenorMonths, grade, monthlyRateBp, interestCentavos, totalRepayableCentavos: amountCentavos + interestCentavos };
}
