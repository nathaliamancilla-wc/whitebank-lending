import type { ValueTransformer } from 'typeorm';

/**
 * Maps a Postgres BIGINT centavos column to a JavaScript integer `number`
 * (ADR-001 R1). `pg` returns BIGINT as a string; this converts it and refuses
 * anything that is not a safe integer instead of silently losing precision.
 */
export const centavosTransformer: ValueTransformer = {
  to(value: number | null | undefined): number | null | undefined {
    if (value === null || value === undefined) return value;
    if (!Number.isSafeInteger(value)) throw new Error('Centavos must be a safe integer.');
    return value;
  },
  from(value: string | null): number | null {
    if (value === null) return null;
    const n = Number(value);
    if (!/^-?\d+$/.test(value) || !Number.isSafeInteger(n)) {
      throw new Error('Stored centavos value is not a safe integer.');
    }
    return n;
  },
};
