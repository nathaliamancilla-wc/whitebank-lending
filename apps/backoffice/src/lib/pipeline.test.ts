import { describe, expect, it } from 'vitest';
import { type CaseStatus, STATUS_LABEL } from './cases';
import { pipelineFor } from './pipeline';
import { OUTCOME_TONE, STATUS_TONE } from './status-tone';

const states = (status: CaseStatus, referred: boolean) => pipelineFor(status, referred).map((s) => `${s.key}:${s.state}`);

describe('pipeline', () => {
  it('A3: an auto-approved case skips review and approval', () => {
    expect(states('APPROVED', false)).toEqual([
      'submitted:done',
      'decision:done',
      'review:skipped',
      'approval:skipped',
      'offer:current',
      'booking:upcoming',
      'disbursed:upcoming',
    ]);
  });

  it('a referred case that was approved shows review and approval done', () => {
    expect(states('APPROVED', true).slice(2, 5)).toEqual(['review:done', 'approval:done', 'offer:current']);
  });

  it('B5: ended and failed cases show where they stopped, with no later stage current', () => {
    expect(states('AUTO_DECLINED', false)).toEqual(['submitted:done', 'decision:stopped', 'review:upcoming', 'approval:upcoming', 'offer:upcoming', 'booking:upcoming', 'disbursed:upcoming']);
    expect(states('DECLINED', true)[3]).toBe('approval:stopped');
    expect(states('OFFER_DECLINED', false)[4]).toBe('offer:stopped');
    expect(states('BOOKING_FAILED', false)[5]).toBe('booking:failed');
    expect(states('DISBURSEMENT_FAILED', false).slice(5)).toEqual(['booking:done', 'disbursed:failed']);
    for (const s of ['AUTO_DECLINED', 'DECLINED', 'OFFER_DECLINED', 'BOOKING_FAILED', 'DISBURSEMENT_FAILED'] as const) {
      expect(states(s, true).some((x) => x.endsWith(':current'))).toBe(false);
    }
  });

  it('every status has exactly one stage that is current, stopped, failed or the last done', () => {
    for (const status of Object.keys(STATUS_LABEL) as CaseStatus[]) {
      for (const referred of [true, false]) {
        const p = pipelineFor(status, referred);
        expect(p).toHaveLength(7);
        expect(p.filter((s) => ['current', 'stopped', 'failed'].includes(s.state)).length + (status === 'DISBURSED' ? 1 : 0)).toBe(1);
      }
    }
    expect(states('DISBURSED', true).every((s) => s.endsWith(':done'))).toBe(true);
    expect(states('SUBMITTED', false).slice(0, 3)).toEqual(['submitted:done', 'decision:current', 'review:upcoming']);
    expect(states('PENDING_BOOKING_CHECK', true)[5]).toBe('booking:current');
    expect(states('BOOKED', true)[6]).toBe('disbursed:current');
  });
});

describe('status tones', () => {
  it('D7: every status and outcome has a tone, and the end states are negative', () => {
    for (const status of Object.keys(STATUS_LABEL) as CaseStatus[]) expect(STATUS_TONE[status]).toBeTruthy();
    expect(STATUS_TONE.REFERRED).toBe('warn');
    expect(STATUS_TONE.PENDING_APPROVAL).toBe('warn');
    expect(STATUS_TONE.PENDING_BOOKING_CHECK).toBe('warn');
    for (const s of ['APPROVED', 'SIGNED', 'BOOKED', 'DISBURSED'] as const) expect(STATUS_TONE[s]).toBe('ok');
    for (const s of ['AUTO_DECLINED', 'DECLINED', 'OFFER_DECLINED', 'BOOKING_FAILED', 'DISBURSEMENT_FAILED'] as const) expect(STATUS_TONE[s]).toBe('bad');
    expect(STATUS_TONE.SUBMITTED).toBe('info');
    expect(OUTCOME_TONE).toEqual({ AUTO_APPROVED: 'ok', REFERRED: 'warn', AUTO_DECLINED: 'bad' });
  });
});
