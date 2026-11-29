/**
 * Display-only score bands for the credit score card (refresh-backoffice-ui
 * design D7, A-60). Copied from the API's scorecard v1 and rule set v1:
 *   apps/api/src/decision/scorecard-v1.ts  (score clamped to 450–820)
 *   apps/api/src/decision/ruleset-v1.ts    (below 600 declines; 700 and above can auto-approve)
 * They decide nothing: the outcome always comes from the API's decision. The
 * bar is drawn only for the exact versions below, so a future scorecard is
 * never drawn against stale bands. Change this file with any new version.
 */
export const BANDS_SCORECARD_VERSION = 'scorecard-v1';
export const BANDS_RULESET_VERSION = 'ruleset-v1';

export const SCORE_MIN = 450;
export const SCORE_MAX = 820;
export const SCORE_DECLINE_BELOW = 600;
export const SCORE_APPROVE_FROM = 700;

/** Whether the bands above describe the decision's versions. */
export function bandsApplyTo(decision: { scorecardVersion: string; rulesetVersion: string }): boolean {
  return decision.scorecardVersion === BANDS_SCORECARD_VERSION && decision.rulesetVersion === BANDS_RULESET_VERSION;
}

/** Where a score sits on the 450–820 bar, as a CSS percentage (a display ratio, not money). */
export function scorePosition(score: number): number {
  const clamped = Math.min(SCORE_MAX, Math.max(SCORE_MIN, score));
  return ((clamped - SCORE_MIN) / (SCORE_MAX - SCORE_MIN)) * 100;
}

/** The three bands as bar segments, each with its share of the bar. */
export const SCORE_BAND_SEGMENTS = [
  { label: 'Below 600', from: SCORE_MIN, to: SCORE_DECLINE_BELOW, tone: 'bad' as const },
  { label: '600–699', from: SCORE_DECLINE_BELOW, to: SCORE_APPROVE_FROM, tone: 'warn' as const },
  { label: '700 and above', from: SCORE_APPROVE_FROM, to: SCORE_MAX, tone: 'ok' as const },
].map((b) => ({ ...b, widthPercent: ((b.to - b.from) / (SCORE_MAX - SCORE_MIN)) * 100 }));
