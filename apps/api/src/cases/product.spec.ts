import {
  AMOUNT_MAX_CENTAVOS,
  AMOUNT_MESSAGE,
  AMOUNT_MIN_CENTAVOS,
  INCOME_MAX_CENTAVOS,
  INCOME_MESSAGE,
  INCOME_MIN_CENTAVOS,
  MONTHLY_RATE_BP_BY_GRADE,
  monthlyRateBp,
  TENOR_MAX_MONTHS,
  TENOR_MESSAGE,
  TENOR_MIN_MONTHS,
} from './product';

/** The peso figures each message must show, written out here, and the centavo limit each must equal (× 100). */
describe('product PL v1', () => {
  it('A2: limit messages match the product limits', () => {
    const cases: [string, string, number][] = [
      [AMOUNT_MESSAGE, '₱20,000', AMOUNT_MIN_CENTAVOS],
      [AMOUNT_MESSAGE, '₱500,000', AMOUNT_MAX_CENTAVOS],
      [INCOME_MESSAGE, '₱1 ', INCOME_MIN_CENTAVOS],
      [INCOME_MESSAGE, '₱10,000,000', INCOME_MAX_CENTAVOS],
    ];
    for (const [message, figure, limit] of cases) {
      expect(message).toContain(figure);
      const pesos = Number(figure.replace(/[₱,\s]/g, ''));
      expect(pesos * 100).toBe(limit);
    }
    expect(TENOR_MESSAGE).toContain(`between ${TENOR_MIN_MONTHS} and ${TENOR_MAX_MONTHS} months`);
    expect([TENOR_MIN_MONTHS, TENOR_MAX_MONTHS]).toEqual([6, 36]);
  });

  it('B3: monthly add-on rates by grade match docs/domain.md section 3', () => {
    // A 1.2%, B 1.4%, C 1.6% per month = 120, 140, 160 basis points.
    expect(MONTHLY_RATE_BP_BY_GRADE).toEqual({ A: 120, B: 140, C: 160 });
  });

  it('B3: v1 offer rates are unchanged', () => {
    expect([monthlyRateBp('v1', 'A'), monthlyRateBp('v1', 'B'), monthlyRateBp('v1', 'C')]).toEqual([120, 140, 160]);
  });

  it('B3: an unknown product version (including "constructor") throws', () => {
    for (const version of ['v2', 'constructor', '__proto__', 'toString']) {
      expect(() => monthlyRateBp(version, 'A')).toThrow(`Unknown product configuration version ${version}.`);
    }
  });
});
