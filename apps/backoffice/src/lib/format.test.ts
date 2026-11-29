import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime, formatWaiting, initials } from './format';
import { HISTORY_ACTION_LABEL, historyActionLabel } from './history-labels';
import { approvalKpis, bookingKpis, earliest, referralKpis, sumCentavos } from './queue-kpis';
import { bandsApplyTo, SCORE_BAND_SEGMENTS, scorePosition } from './score-bands';

describe('time formatting', () => {
  it('A3: absolute times are in Manila time and the same on every call', () => {
    const iso = '2026-11-28T07:00:00.000Z'; // 3:00 PM in Manila
    expect(formatDateTime(iso)).toBe(formatDateTime(iso));
    expect(formatDateTime(iso)).toMatch(/28/);
    expect(formatDateTime(iso)).toMatch(/3:00/);
    expect(formatDate('2026-11-28T20:00:00.000Z')).toMatch(/29/); // already the 29th in Manila
  });

  it('waiting times are coarse and never negative', () => {
    const now = new Date('2026-11-29T12:00:00.000Z').getTime();
    expect(formatWaiting('2026-11-29T11:59:30.000Z', now)).toBe('just now');
    expect(formatWaiting('2026-11-29T11:48:00.000Z', now)).toBe('12 min');
    expect(formatWaiting('2026-11-29T09:00:00.000Z', now)).toBe('3 h');
    expect(formatWaiting('2026-11-27T11:00:00.000Z', now)).toBe('2 d');
    expect(formatWaiting('2026-11-29T13:00:00.000Z', now)).toBe('just now');
  });

  it('initials', () => {
    expect(initials('Paolo Tan')).toBe('PT');
    expect(initials('  Rina  Aquino Cruz ')).toBe('RA');
  });
});

describe('history labels', () => {
  it('B6: every recorded action code has a plain label that is not the code', () => {
    const codes = [
      'APPLICATION_SUBMITTED', 'DECISION_AUTO_APPROVED', 'DECISION_REFERRED', 'DECISION_AUTO_DECLINED',
      'DECISION_RERUN_AUTO_APPROVED', 'DECISION_RERUN_REFERRED', 'DECISION_RERUN_AUTO_DECLINED',
      'RECOMMENDED_APPROVE_AS_REQUESTED', 'RECOMMENDED_COUNTER_OFFER', 'RECOMMENDED_DECLINE', 'REFERRAL_APPROVED', 'REFERRAL_DECLINED',
      'OFFER_ACCEPTED_AND_SIGNED', 'OFFER_DECLINED', 'BOOKING_PREPARED', 'BOOKING_REJECTED', 'LOAN_BOOKED', 'BOOKING_FAILED', 'LOAN_DISBURSED', 'DISBURSEMENT_FAILED',
    ];
    expect(Object.keys(HISTORY_ACTION_LABEL).sort()).toEqual([...codes].sort());
    for (const code of codes) {
      expect(historyActionLabel(code)).toBeTruthy();
      expect(historyActionLabel(code)).not.toBe(code);
    }
    expect(historyActionLabel('SOMETHING_NEW')).toBe('SOMETHING_NEW');
    expect(historyActionLabel('__proto__')).toBe('__proto__');
  });
});

describe('score bands (display only)', () => {
  it('are drawn only for scorecard-v1 and ruleset-v1', () => {
    expect(bandsApplyTo({ scorecardVersion: 'scorecard-v1', rulesetVersion: 'ruleset-v1' })).toBe(true);
    expect(bandsApplyTo({ scorecardVersion: 'scorecard-v2', rulesetVersion: 'ruleset-v1' })).toBe(false);
    expect(bandsApplyTo({ scorecardVersion: 'scorecard-v1', rulesetVersion: 'ruleset-v2' })).toBe(false);
  });

  it('place a score on the 450–820 bar, clamped', () => {
    expect(scorePosition(450)).toBe(0);
    expect(scorePosition(820)).toBe(100);
    expect(scorePosition(300)).toBe(0);
    expect(scorePosition(900)).toBe(100);
    expect(scorePosition(746)).toBeGreaterThan(scorePosition(700));
    const widths = SCORE_BAND_SEGMENTS.map((s) => s.widthPercent);
    expect(widths.reduce((a, b) => a + b, 0)).toBeCloseTo(100);
  });
});

describe('queue KPIs', () => {
  it('sum integer centavos only and find the oldest', () => {
    expect(sumCentavos([15_000_000, 20_000_000])).toBe(35_000_000);
    expect(() => sumCentavos([Number.MAX_SAFE_INTEGER, 1])).toThrow();
    expect(earliest([])).toBeNull();
    expect(earliest(['2026-11-29T00:00:00.000Z', '2026-11-28T00:00:00.000Z'])).toBe('2026-11-28T00:00:00.000Z');
  });

  it('per queue', () => {
    const ref = (amount: number, codes: string[], at: string) => ({
      id: at, reference: 'PL', applicantName: 'x', amountCentavos: amount, tenorMonths: 12, decidedAt: at, reasons: codes.map((code) => ({ code, label: code })),
    });
    expect(referralKpis([ref(20_000_000, ['THIN_FILE'], '2026-11-29T00:00:00.000Z'), ref(5_000_000, ['BUREAU_UNAVAILABLE'], '2026-11-28T00:00:00.000Z')])).toEqual({
      count: 2, requestedCentavos: 25_000_000, oldestSince: '2026-11-28T00:00:00.000Z', providerOutages: 1,
    });

    const appr = (approvable: boolean, reason: string | null, kind: string) =>
      ({ approvable, notApprovableReason: reason, recommendation: { kind } }) as never;
    expect(approvalKpis([appr(true, null, 'APPROVE_AS_REQUESTED'), appr(false, 'ABOVE_AUTHORITY', 'APPROVE_AS_REQUESTED'), appr(false, 'DECLINE_RECOMMENDED', 'DECLINE')])).toEqual({
      count: 3, approvable: 1, aboveAuthority: 1, overrides: 1,
    });

    const book = (stage: string, amount: number) => ({ stage, amountCentavos: amount }) as never;
    expect(bookingKpis([book('READY_TO_PREPARE', 100), book('EXCEPTION', 200), book('EXCEPTION', 300)])).toEqual({ ready: 1, awaitingCheck: 0, exceptions: 2, totalCentavos: 600 });
  });
});
