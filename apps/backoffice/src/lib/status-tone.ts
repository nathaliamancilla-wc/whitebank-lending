import type { CaseStatus, DecisionOutcome } from './cases';

/**
 * The tone a status or outcome is shown in (staff-console spec, "Statuses and
 * outcomes are shown with a label and a tone"). The label is always shown as
 * text too, so colour is never the only signal.
 */
export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral';

export const STATUS_TONE: Record<CaseStatus, Tone> = {
  SUBMITTED: 'info',
  AUTO_DECLINED: 'bad',
  REFERRED: 'warn',
  PENDING_APPROVAL: 'warn',
  APPROVED: 'ok',
  DECLINED: 'bad',
  SIGNED: 'ok',
  OFFER_DECLINED: 'bad',
  PENDING_BOOKING_CHECK: 'warn',
  BOOKED: 'ok',
  BOOKING_FAILED: 'bad',
  DISBURSED: 'ok',
  DISBURSEMENT_FAILED: 'bad',
};

export const OUTCOME_TONE: Record<DecisionOutcome, Tone> = {
  AUTO_APPROVED: 'ok',
  REFERRED: 'warn',
  AUTO_DECLINED: 'bad',
};

/** Pill classes per tone: token colours only (design D1). */
export const TONE_PILL: Record<Tone, string> = {
  ok: 'bg-green-050 text-green-700 ring-green-100',
  warn: 'bg-gold-050 text-gold-700 ring-gold-200',
  bad: 'bg-red-050 text-red-700 ring-red-100',
  info: 'bg-blue-050 text-blue-700 ring-blue-100',
  neutral: 'bg-slate-100 text-ink-700 ring-slate-200',
};
