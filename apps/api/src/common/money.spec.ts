import { dtiFraction, formatPercentOneDecimal, isAbovePercent, isBelowPercent, isWholePesos } from './money';

describe('money', () => {
  it('isWholePesos accepts whole-peso centavo integers only', () => {
    expect(isWholePesos(2_000_000)).toBe(true);
    expect(isWholePesos(0)).toBe(true);
    expect(isWholePesos(2_000_050)).toBe(false);
    expect(isWholePesos(2_000_000.5)).toBe(false);
    expect(isWholePesos(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
    expect(isWholePesos(Number.NaN)).toBe(false);
    expect(isWholePesos('2000000')).toBe(false);
  });
});

describe('DTI fraction', () => {
  const GRADE_C_BP = 160;
  const dti = (obligationsPesos: number, principalPesos: number, tenorMonths: number, incomePesos: number) =>
    dtiFraction({
      obligationsCentavos: obligationsPesos * 100,
      principalCentavos: principalPesos * 100,
      tenorMonths,
      incomeCentavos: incomePesos * 100,
      monthlyRateBp: GRADE_C_BP,
    });

  it('D9: DTI values match docs/domain.md section 4', () => {
    const maria = dti(5_000, 150_000, 24, 85_000);
    const joel = dti(3_500, 200_000, 36, 45_000);
    const bea = dti(9_000, 50_000, 12, 30_000);
    const nico = dti(18_000, 100_000, 24, 35_000);
    const maria400 = dti(5_000, 400_000, 24, 85_000);
    expect([maria, joel, bea, nico, maria400].map(formatPercentOneDecimal)).toEqual(['16.1', '27.2', '46.6', '67.9', '33.0']);

    expect(isBelowPercent(maria, 25)).toBe(true);
    expect(isBelowPercent(joel, 25)).toBe(false);
    expect(isBelowPercent(joel, 35)).toBe(true);
    expect(isAbovePercent(bea, 40)).toBe(true);
    expect(isBelowPercent(bea, 45)).toBe(false);
    expect(isAbovePercent(nico, 60)).toBe(true);
    expect(isAbovePercent(maria400, 40)).toBe(false);
    expect(isBelowPercent(maria400, 35)).toBe(true);
    // Exactly 60% is not above 60%: obligations 600, nothing borrowed, income 1,000.
    const exactly60 = dtiFraction({ obligationsCentavos: 60_000, principalCentavos: 0, tenorMonths: 12, incomeCentavos: 100_000, monthlyRateBp: GRADE_C_BP });
    expect(isAbovePercent(exactly60, 60)).toBe(false);
    expect(formatPercentOneDecimal(exactly60)).toBe('60.0');
  });

  it('refuses non-integer or zero inputs', () => {
    expect(() => dtiFraction({ obligationsCentavos: 1.5, principalCentavos: 1, tenorMonths: 1, incomeCentavos: 1, monthlyRateBp: 160 })).toThrow();
    expect(() => dtiFraction({ obligationsCentavos: 0, principalCentavos: 1, tenorMonths: 0, incomeCentavos: 1, monthlyRateBp: 160 })).toThrow();
  });
});
