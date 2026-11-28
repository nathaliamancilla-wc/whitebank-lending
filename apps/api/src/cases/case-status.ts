/** Every status a loan case can be in (docs/domain.md §9). The database enum `case_status` has the same values. */
export const CASE_STATUSES = [
  'SUBMITTED',
  'AUTO_DECLINED',
  'REFERRED',
  'PENDING_APPROVAL',
  'APPROVED',
  'DECLINED',
  'SIGNED',
  'OFFER_DECLINED',
  'PENDING_BOOKING_CHECK',
  'BOOKED',
  'BOOKING_FAILED',
  'DISBURSED',
  'DISBURSEMENT_FAILED',
] as const;

export type CaseStatus = (typeof CASE_STATUSES)[number];
