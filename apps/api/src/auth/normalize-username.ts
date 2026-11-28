/**
 * The one username normalization, used by both the sign-in lookup and the
 * sign-in throttle key, so " Paolo.Tan" and "paolo.tan" are the same account
 * and share one limit. Anything that is not a string becomes "" (never a crash;
 * validation then answers 400).
 */
export function normalizeUsername(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}
