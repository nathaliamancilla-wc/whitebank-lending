import type { OfferSigned } from '@whitebank/contracts';

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const hasExactKeys = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).length === keys.length && keys.every((k) => Object.hasOwn(v, k));
export const isReference = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(v);
export const isIsoInstant = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 40 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(v) && !Number.isNaN(Date.parse(v));

/** A usable e-signature reply (add-booking design D7); anything else is treated as `malformed`. */
export function isOfferSigned(v: unknown): v is OfferSigned {
  return isObject(v) && hasExactKeys(v, ['simulated', 'envelopeId', 'signedAt']) && v.simulated === true && isReference(v.envelopeId) && isIsoInstant(v.signedAt);
}
