/**
 * Personal loan product `PL`, configuration `v1` (docs/domain.md §3) and the
 * declared-income bounds of assumption A-21. Versioned code, not a table
 * (design D1, docs/domain.md §11). All money in integer centavos (ADR-001 R1).
 *
 * The validation messages name the limits in pesos as fixed text, kept here
 * next to the numbers they describe; they are never computed from centavos
 * (ADR-001 R5/R7). `product.spec.ts` checks that the two agree.
 */
export const PRODUCT_CODE = 'PL';
export const PRODUCT_CONFIG_VERSION = 'v1';

export const AMOUNT_MIN_CENTAVOS = 2_000_000; // ₱20,000
export const AMOUNT_MAX_CENTAVOS = 50_000_000; // ₱500,000
export const TENOR_MIN_MONTHS = 6;
export const TENOR_MAX_MONTHS = 36;
export const INCOME_MIN_CENTAVOS = 100; // ₱1
export const INCOME_MAX_CENTAVOS = 1_000_000_000; // ₱10,000,000

export const AMOUNT_MESSAGE = 'Amount must be between ₱20,000 and ₱500,000, in whole pesos.';
export const TENOR_MESSAGE = 'Tenor must be between 6 and 36 months, in whole months.';
export const INCOME_MESSAGE = 'Declared monthly income must be between ₱1 and ₱10,000,000, in whole pesos.';
export const APPLICANT_MESSAGE = 'Choose an applicant from the list.';

/** The core bank's product code for PL (docs/domain.md §3). */
export const CORE_PRODUCT_CODE = 'CORE-PL-01';

/**
 * Monthly add-on interest rate by grade, in basis points (docs/domain.md §3,
 * A-02; ADR-001 R2). Grades D and E have no rate: a case with them is never
 * approved, so it never becomes an offer.
 */
export const MONTHLY_RATE_BP_BY_GRADE: Readonly<Record<'A' | 'B' | 'C', number>> = { A: 120, B: 140, C: 160 };

/**
 * Rate tables by product configuration version (align-with-brief D4, A-76):
 * an in-flight case keeps the rates of the version it started on (PRD).
 */
export const MONTHLY_RATE_BP_BY_VERSION: Readonly<Record<string, Readonly<Record<'A' | 'B' | 'C', number>>>> = { v1: MONTHLY_RATE_BP_BY_GRADE };

/** The monthly rate for a grade under a product configuration version. An unknown version is a programming error. */
export function monthlyRateBp(productConfigVersion: string, grade: 'A' | 'B' | 'C'): number {
  if (!Object.hasOwn(MONTHLY_RATE_BP_BY_VERSION, productConfigVersion)) throw new Error(`Unknown product configuration version ${productConfigVersion}.`);
  return MONTHLY_RATE_BP_BY_VERSION[productConfigVersion][grade];
}
