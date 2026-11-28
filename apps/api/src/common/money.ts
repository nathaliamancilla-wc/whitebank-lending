/**
 * The API's money module (ADR-001 R5). Every amount is an integer number of
 * centavos (ADR-001 R1). Rounding and money arithmetic live here and nowhere
 * else (ADR-001 R5): the whole-peso check, the DTI fraction, and add-on
 * interest with its schedule split (ADR-001 R3, R4).
 */

/** ₱1 in centavos. */
export const ONE_PESO_CENTAVOS = 100;

/** True when `centavos` is a safe integer that is an exact number of pesos (no centavo part). */
export function isWholePesos(centavos: unknown): centavos is number {
  return typeof centavos === 'number' && Number.isSafeInteger(centavos) && centavos % ONE_PESO_CENTAVOS === 0;
}

/** An exact ratio of two integers. Never converted to a float (ADR-001). */
export interface Fraction {
  numerator: bigint;
  denominator: bigint;
}

/**
 * Debt-to-income as an exact fraction (docs/domain.md §5.1, add-credit-decision
 * design D4): (obligations + add-on installment) ÷ income, where the installment
 * is (P + P·rate·T/10000) ÷ T. Multiplied through by 10000·T:
 *   (O·10000·T + P·(10000 + rate·T)) / (I·10000·T)
 * All inputs are integer centavos, months and basis points per month.
 */
export function dtiFraction(input: {
  obligationsCentavos: number;
  principalCentavos: number;
  tenorMonths: number;
  incomeCentavos: number;
  monthlyRateBp: number;
}): Fraction {
  for (const v of Object.values(input)) {
    if (!Number.isSafeInteger(v) || v < 0) throw new Error('DTI inputs must be non-negative safe integers.');
  }
  if (input.tenorMonths === 0 || input.incomeCentavos === 0) throw new Error('Tenor and income must be positive.');
  const O = BigInt(input.obligationsCentavos);
  const P = BigInt(input.principalCentavos);
  const T = BigInt(input.tenorMonths);
  const I = BigInt(input.incomeCentavos);
  const R = BigInt(input.monthlyRateBp);
  const scale = BigInt(10_000);
  return { numerator: O * scale * T + P * (scale + R * T), denominator: I * scale * T };
}

/** fraction > percent/100, compared exactly. */
export function isAbovePercent(f: Fraction, percent: number): boolean {
  return f.numerator * BigInt(100) > BigInt(percent) * f.denominator;
}

/** fraction < percent/100, compared exactly. */
export function isBelowPercent(f: Fraction, percent: number): boolean {
  return f.numerator * BigInt(100) < BigInt(percent) * f.denominator;
}

/** "16.1": the fraction as a percentage with one decimal, rounded half-up once. For display only. */
export function formatPercentOneDecimal(f: Fraction): string {
  const tenths = (f.numerator * BigInt(2000) + f.denominator) / (BigInt(2) * f.denominator);
  return `${tenths / BigInt(10)}.${tenths % BigInt(10)}`;
}

const assertSafeNonNegative = (name: string, v: number) => {
  if (!Number.isSafeInteger(v) || v < 0) throw new Error(`${name} must be a non-negative safe integer.`);
};

/**
 * Add-on interest for a whole loan (ADR-001 R3): principal × rate_bp × tenor ÷
 * 10,000, rounded half-up to the centavo once. BigInt, so no intermediate
 * product can lose precision: (P·R·T·2 + 10000) ÷ 20000, floored.
 */
export function addOnInterestCentavos(principalCentavos: number, monthlyRateBp: number, tenorMonths: number): number {
  assertSafeNonNegative('Principal', principalCentavos);
  assertSafeNonNegative('Rate', monthlyRateBp);
  assertSafeNonNegative('Tenor', tenorMonths);
  if (tenorMonths === 0) throw new Error('Tenor must be at least 1 month.');
  const scaled = BigInt(principalCentavos) * BigInt(monthlyRateBp) * BigInt(tenorMonths) * BigInt(2) + BigInt(10_000);
  const interest = scaled / BigInt(20_000);
  if (interest > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Interest is too large.');
  return Number(interest);
}

/**
 * Splits an amount into `n` parts: each regular part is floor(amount ÷ n) and
 * the last part absorbs the remainder (ADR-001 R4). regular × (n − 1) + last = amount.
 */
export function splitLastAbsorbs(amountCentavos: number, n: number): { regular: number; last: number } {
  assertSafeNonNegative('Amount', amountCentavos);
  if (!Number.isSafeInteger(n) || n < 1) throw new Error('The number of parts must be a positive integer.');
  const regular = Math.floor(amountCentavos / n); // both safe integers: exact
  return { regular, last: amountCentavos - regular * (n - 1) };
}

export interface ScheduleAmounts {
  principalCentavos: number;
  interestCentavos: number;
  totalCentavos: number;
}

/** The `n` installments of an add-on loan: principal and interest each split with the last row absorbing remainders (docs/domain.md §8). */
export function addOnScheduleAmounts(principalCentavos: number, interestCentavos: number, n: number): ScheduleAmounts[] {
  const p = splitLastAbsorbs(principalCentavos, n);
  const i = splitLastAbsorbs(interestCentavos, n);
  return Array.from({ length: n }, (_, k) => {
    const last = k === n - 1;
    const principal = last ? p.last : p.regular;
    const interest = last ? i.last : i.regular;
    return { principalCentavos: principal, interestCentavos: interest, totalCentavos: principal + interest };
  });
}
