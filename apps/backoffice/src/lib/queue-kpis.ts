import type { ApprovalQueueItem, BookingQueueItem, ReferralQueueItem } from './cases';

/**
 * KPI figures for a queue page, worked out from the queue's own items
 * (refresh-backoffice-ui design D8). Money is only added as integer centavos
 * and shown through formatPesos (ADR-001 R1, R5): nothing here divides money.
 */

/** Sum of integer centavos. Throws rather than lose precision. */
export function sumCentavos(values: number[]): number {
  const total = values.reduce((sum, v) => sum + v, 0);
  if (!Number.isSafeInteger(total)) throw new Error('Centavo total is out of range.');
  return total;
}

/** The earliest of some ISO times, or null for none. */
export function earliest(isos: string[]): string | null {
  return isos.reduce<string | null>((min, iso) => (min === null || new Date(iso).getTime() < new Date(min).getTime() ? iso : min), null);
}

const PROVIDER_OUTAGE = new Set(['BUREAU_UNAVAILABLE', 'AML_UNAVAILABLE', 'CORE_UNAVAILABLE']);

export function referralKpis(items: ReferralQueueItem[]) {
  return {
    count: items.length,
    requestedCentavos: sumCentavos(items.map((i) => i.amountCentavos)),
    oldestSince: earliest(items.map((i) => i.decidedAt)),
    providerOutages: items.filter((i) => i.reasons.some((r) => PROVIDER_OUTAGE.has(r.code))).length,
  };
}

export function approvalKpis(items: ApprovalQueueItem[]) {
  return {
    count: items.length,
    approvable: items.filter((i) => i.approvable).length,
    aboveAuthority: items.filter((i) => i.notApprovableReason === 'ABOVE_AUTHORITY').length,
    overrides: items.filter((i) => i.recommendation.kind !== 'APPROVE_AS_REQUESTED').length,
  };
}

export function bookingKpis(items: BookingQueueItem[]) {
  return {
    ready: items.filter((i) => i.stage === 'READY_TO_PREPARE').length,
    awaitingCheck: items.filter((i) => i.stage === 'AWAITING_CHECK').length,
    exceptions: items.filter((i) => i.stage === 'EXCEPTION').length,
    totalCentavos: sumCentavos(items.map((i) => i.amountCentavos)),
  };
}
