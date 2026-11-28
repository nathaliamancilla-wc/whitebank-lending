/**
 * The API's money module (ADR-001 R5). Every amount is an integer number of
 * centavos (ADR-001 R1). Rounding and money arithmetic live here and nowhere
 * else; this slice only needs the whole-peso check. Interest arrives with
 * booking (slice 5).
 */

/** ₱1 in centavos. */
export const ONE_PESO_CENTAVOS = 100;

/** True when `centavos` is a safe integer that is an exact number of pesos (no centavo part). */
export function isWholePesos(centavos: unknown): centavos is number {
  return typeof centavos === 'number' && Number.isSafeInteger(centavos) && centavos % ONE_PESO_CENTAVOS === 0;
}
