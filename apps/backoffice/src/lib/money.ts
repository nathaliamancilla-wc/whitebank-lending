/**
 * The console's money helpers (ADR-001 R7: pesos are formatted only in the UI).
 * Both work on digit strings: no float, no division, no `toFixed`, so a peso
 * amount can never drift by a centavo on its way to or from the API.
 */

const WHOLE_PESOS = /^(\d{1,3}(,\d{3})+|\d+)$/;

/**
 * Whole pesos typed by staff ("150,000" or "150000") → integer centavos, or
 * null when the text is not a whole, non-negative peso amount (decimals,
 * signs, exponents, misplaced commas, too large).
 */
export function parsePesos(text: string): number | null {
  const trimmed = text.trim();
  if (!WHOLE_PESOS.test(trimmed)) return null;
  const centavos = Number(`${trimmed.replace(/,/g, '')}00`);
  return Number.isSafeInteger(centavos) ? centavos : null;
}

/** Integer centavos → "₱150,000.00". Throws for anything but a non-negative safe integer. */
export function formatPesos(centavos: number): string {
  if (!Number.isSafeInteger(centavos) || centavos < 0) throw new Error('Centavos must be a non-negative safe integer.');
  const digits = String(centavos).padStart(3, '0');
  const pesos = digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `₱${pesos}.${digits.slice(-2)}`;
}
