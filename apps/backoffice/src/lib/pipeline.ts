import type { CaseStatus } from './cases';

/**
 * Where a case is in the lending pipeline (staff-console spec, "The case page
 * shows where the case is in the pipeline"). Derived only from the status the
 * API returns and whether the case was referred; the state machine itself is
 * the API's (docs/domain.md §9).
 */
export type StageKey = 'submitted' | 'decision' | 'review' | 'approval' | 'offer' | 'booking' | 'disbursed';
export type StageState = 'done' | 'current' | 'skipped' | 'stopped' | 'failed' | 'upcoming';

export const STAGES: readonly { key: StageKey; label: string }[] = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'decision', label: 'Decision' },
  { key: 'review', label: 'Review' },
  { key: 'approval', label: 'Approval' },
  { key: 'offer', label: 'Offer & signature' },
  { key: 'booking', label: 'Booking' },
  { key: 'disbursed', label: 'Disbursed' },
];

export const STAGE_STATE_LABEL: Record<StageState, string> = {
  done: 'done',
  current: 'current stage',
  skipped: 'skipped',
  stopped: 'ended here',
  failed: 'failed',
  upcoming: 'not reached',
};

/** For each status: the stage it is at, and how that stage stands. */
const AT: Record<CaseStatus, { stage: StageKey; state: 'current' | 'stopped' | 'failed' | 'done' }> = {
  SUBMITTED: { stage: 'decision', state: 'current' },
  AUTO_DECLINED: { stage: 'decision', state: 'stopped' },
  REFERRED: { stage: 'review', state: 'current' },
  PENDING_APPROVAL: { stage: 'approval', state: 'current' },
  DECLINED: { stage: 'approval', state: 'stopped' },
  APPROVED: { stage: 'offer', state: 'current' },
  OFFER_DECLINED: { stage: 'offer', state: 'stopped' },
  SIGNED: { stage: 'booking', state: 'current' },
  PENDING_BOOKING_CHECK: { stage: 'booking', state: 'current' },
  BOOKING_FAILED: { stage: 'booking', state: 'failed' },
  BOOKED: { stage: 'disbursed', state: 'current' },
  DISBURSEMENT_FAILED: { stage: 'disbursed', state: 'failed' },
  DISBURSED: { stage: 'disbursed', state: 'done' },
};

const REFERRAL_STAGES: readonly StageKey[] = ['review', 'approval'];

export function pipelineFor(status: CaseStatus, hasReferral: boolean): { key: StageKey; label: string; state: StageState }[] {
  const at = AT[status];
  const atIndex = STAGES.findIndex((s) => s.key === at.stage);
  return STAGES.map((s, i) => {
    let state: StageState;
    if (i < atIndex) state = !hasReferral && REFERRAL_STAGES.includes(s.key) ? 'skipped' : 'done';
    else if (i === atIndex) state = at.state;
    else state = 'upcoming';
    return { ...s, state };
  });
}
