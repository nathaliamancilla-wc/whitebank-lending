import {
  NOT_FOR_APPROVE_AS_REQUESTED_MESSAGE,
  NOT_FOR_DECLINE_MESSAGE,
  COUNTER_AMOUNT_MESSAGE,
  COUNTER_TENOR_MESSAGE,
  COUNTER_UNCHANGED_MESSAGE,
  RATIONALE_MESSAGE,
  REASON_CODE_MESSAGE,
} from './override-reasons';
import { AMOUNT_MIN_CENTAVOS, TENOR_MAX_MONTHS, TENOR_MIN_MONTHS } from '../cases/product';
import { isWholePesos } from '../common/money';
import type { RecommendationDto } from './referrals.dto';

type FieldErr = { field: string; message: string };

/** Sent means the key was in the body, even as null (design D3; JSON cannot carry undefined). */
const sent = (v: unknown): boolean => v !== undefined;
const missing = (v: unknown): boolean => v === undefined || v === null;

/**
 * Design D3 layer 2: which fields each kind needs or refuses, before any
 * database read. Approve as requested takes nothing else; an override (counter-
 * offer or decline) needs a reason code and a rationale (A-50); a decline has no
 * terms; a counter-offer needs both terms.
 */
export function recommendationShapeErrors(dto: RecommendationDto): FieldErr[] {
  const errors: FieldErr[] = [];
  const fields = ['amountCentavos', 'tenorMonths', 'overrideReasonCode', 'rationale'] as const;
  if (dto.kind === 'APPROVE_AS_REQUESTED') {
    for (const f of fields)
      if (sent(dto[f]))
        errors.push({
          field: f,
          message: NOT_FOR_APPROVE_AS_REQUESTED_MESSAGE,
        });
    return errors;
  }
  if (dto.kind === 'DECLINE') {
    for (const f of ['amountCentavos', 'tenorMonths'] as const) if (sent(dto[f])) errors.push({ field: f, message: NOT_FOR_DECLINE_MESSAGE });
  } else {
    if (missing(dto.amountCentavos)) errors.push({ field: 'amountCentavos', message: COUNTER_AMOUNT_MESSAGE });
    if (missing(dto.tenorMonths)) errors.push({ field: 'tenorMonths', message: COUNTER_TENOR_MESSAGE });
  }
  if (missing(dto.overrideReasonCode)) errors.push({ field: 'overrideReasonCode', message: REASON_CODE_MESSAGE });
  if (missing(dto.rationale)) errors.push({ field: 'rationale', message: RATIONALE_MESSAGE });
  return errors;
}

/**
 * Design D3 layer 3, A-47: a counter-offer in whole pesos from ₱20,000 to the
 * requested amount, tenor 6–36 months, changing at least one term.
 */
export function counterOfferErrors(
  terms: { amountCentavos: number; tenorMonths: number },
  requested: { amountCentavos: number; tenorMonths: number },
): FieldErr[] {
  const errors: FieldErr[] = [];
  const a = terms.amountCentavos;
  if (!isWholePesos(a) || a < AMOUNT_MIN_CENTAVOS || a > requested.amountCentavos) errors.push({ field: 'amountCentavos', message: COUNTER_AMOUNT_MESSAGE });
  if (terms.tenorMonths < TENOR_MIN_MONTHS || terms.tenorMonths > TENOR_MAX_MONTHS) errors.push({ field: 'tenorMonths', message: COUNTER_TENOR_MESSAGE });
  if (errors.length === 0 && a === requested.amountCentavos && terms.tenorMonths === requested.tenorMonths) {
    errors.push({
      field: 'amountCentavos',
      message: COUNTER_UNCHANGED_MESSAGE,
    });
  }
  return errors;
}
