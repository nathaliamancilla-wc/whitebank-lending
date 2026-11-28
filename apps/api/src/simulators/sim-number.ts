import { randomBytes } from 'node:crypto';

/** A simulated reference such as `SIM-PL-3F9A0C21B7`: random, so it never repeats across API restarts. */
export function simNumber(prefix: 'SIM-PL' | 'SIM-DSB' | 'SIM-ENV'): string {
  return `${prefix}-${randomBytes(5).toString('hex').toUpperCase()}`;
}
