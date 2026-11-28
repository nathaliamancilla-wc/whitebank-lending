import { addOnInterestCentavos, addOnScheduleAmounts, dtiFraction, formatPercentOneDecimal, isAbovePercent, isBelowPercent, isWholePesos, splitLastAbsorbs } from './money';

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

describe('add-on interest and schedule (ADR-001 R3, R4)', () => {
  const sum = (rows: { principalCentavos: number; interestCentavos: number; totalCentavos: number }[]) => ({
    principal: rows.reduce((a, r) => a + r.principalCentavos, 0),
    interest: rows.reduce((a, r) => a + r.interestCentavos, 0),
    total: rows.reduce((a, r) => a + r.totalCentavos, 0),
  });

  it("B3: Joel's counter-offer schedule matches docs/domain.md", () => {
    const interest = addOnInterestCentavos(12_000_000, 160, 36);
    expect(interest).toBe(6_912_000);
    const rows = addOnScheduleAmounts(12_000_000, interest, 36);
    expect(rows).toHaveLength(36);
    for (const r of rows.slice(0, 35)) expect(r.totalCentavos).toBe(525_333);
    expect(rows[35].totalCentavos).toBe(525_345);
    expect(sum(rows)).toEqual({ principal: 12_000_000, interest: 6_912_000, total: 18_912_000 });
  });

  it('B3: interest is rounded half-up once', () => {
    expect(addOnInterestCentavos(1_000_050, 100, 1)).toBe(10_001); // 10000.50
    expect(addOnInterestCentavos(1_000_049, 100, 1)).toBe(10_000); // 10000.49
    expect(addOnInterestCentavos(1_000_051, 100, 1)).toBe(10_001); // 10000.51
    for (const p of [1_000_050, 1_000_049, 1_000_051]) {
      const i = addOnInterestCentavos(p, 100, 1);
      expect(sum(addOnScheduleAmounts(p, i, 1))).toEqual({ principal: p, interest: i, total: p + i });
    }
  });

  it('B3: the schedule total equals principal plus interest to the centavo', () => {
    const interest = addOnInterestCentavos(10_000_100, 120, 7);
    expect(interest).toBe(840_008);
    const rows = addOnScheduleAmounts(10_000_100, interest, 7);
    for (const r of rows.slice(0, 6)) expect(r).toEqual({ principalCentavos: 1_428_585, interestCentavos: 120_001, totalCentavos: 1_548_586 });
    expect(rows[6]).toEqual({ principalCentavos: 1_428_590, interestCentavos: 120_002, totalCentavos: 1_548_592 });
    expect(sum(rows)).toEqual({ principal: 10_000_100, interest: 840_008, total: 10_840_108 });

    for (const principal of [2_000_000, 12_345_600, 50_000_000]) {
      for (const rate of [120, 140, 160]) {
        for (let tenor = 6; tenor <= 36; tenor++) {
          const i = addOnInterestCentavos(principal, rate, tenor);
          const all = addOnScheduleAmounts(principal, i, tenor);
          expect(all).toHaveLength(tenor);
          expect(sum(all)).toEqual({ principal, interest: i, total: principal + i });
          for (const r of all) expect(r.totalCentavos).toBe(r.principalCentavos + r.interestCentavos);
        }
      }
    }
  });

  it('refuses unsafe, negative or zero-tenor inputs', () => {
    expect(() => addOnInterestCentavos(-1, 120, 6)).toThrow();
    expect(() => addOnInterestCentavos(1.5, 120, 6)).toThrow();
    expect(() => addOnInterestCentavos(Number.MAX_SAFE_INTEGER + 1, 120, 6)).toThrow();
    expect(() => addOnInterestCentavos(100, 120, 0)).toThrow();
    expect(() => splitLastAbsorbs(100, 0)).toThrow();
    expect(() => splitLastAbsorbs(-5, 2)).toThrow();
    expect(splitLastAbsorbs(100, 3)).toEqual({ regular: 33, last: 34 });
  });
});
