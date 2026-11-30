import { offerInstallments, offerTermsFor } from './offer-terms';

/** loan-offers "An approved case shows its offer" (A-76, align-with-brief D4). */
describe('offer terms by product configuration version', () => {
  const autoApproved = (grade: string) => ({ outcome: 'AUTO_APPROVED', grade });

  it("B5: the offer uses the rates of the case's product version", () => {
    const terms = offerTermsFor({ amountCentavos: 20_000_000, tenorMonths: 36, productConfigVersion: 'v1' }, autoApproved('C'), null);
    // v1 grade C: 160 bp a month; 20000000 × 160 × 36 ÷ 10000 = 11520000.
    expect(terms).toEqual({ amountCentavos: 20_000_000, tenorMonths: 36, grade: 'C', monthlyRateBp: 160, interestCentavos: 11_520_000, totalRepayableCentavos: 31_520_000 });

    // A version with no rate table is never priced with another version's rates.
    expect(() => offerTermsFor({ amountCentavos: 20_000_000, tenorMonths: 36, productConfigVersion: 'v2' }, autoApproved('C'), null)).toThrow(
      'Unknown product configuration version v2.',
    );
    // The same for an approved referral's offer (the other path through offerTermsFor).
    const referred = { outcome: 'REFERRED', grade: 'C' };
    const approved = { outcome: 'APPROVED', amountCentavos: 12_000_000, tenorMonths: 36, grade: 'C' };
    expect(offerTermsFor({ amountCentavos: 20_000_000, tenorMonths: 36, productConfigVersion: 'v1' }, referred, approved)).toMatchObject({ monthlyRateBp: 160, interestCentavos: 6_912_000 });
    expect(() => offerTermsFor({ amountCentavos: 20_000_000, tenorMonths: 36, productConfigVersion: 'v2' }, referred, approved)).toThrow(
      'Unknown product configuration version v2.',
    );
  });
});

describe('estimated installments (A-86)', () => {
  it("B3: the estimated installments add up to the total", () => {
    // Maria: ₱150,000 / 24 at grade A, interest ₱43,200 — every installment ₱8,050.00.
    expect(offerInstallments(15_000_000, 4_320_000, 24)).toEqual({ monthlyInstallmentCentavos: 805_000, lastInstallmentCentavos: 805_000 });
    // Joel's counter-offer: ₱120,000 / 36 at grade C, interest ₱69,120 — the last row absorbs the remainder.
    const joel = offerInstallments(12_000_000, 6_912_000, 36);
    expect(joel).toEqual({ monthlyInstallmentCentavos: 525_333, lastInstallmentCentavos: 525_345 });
    expect(joel.monthlyInstallmentCentavos * 35 + joel.lastInstallmentCentavos).toBe(18_912_000);
  });
});

