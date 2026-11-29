import type { DecisionRecord } from '../decision/decision-record.entity';
import { decide, type DecisionInputs } from '../decision/engine';
import { replayMatches } from './decision.view';

/** close-audit-gaps design D6: the replay check compares a stored record with a fresh replay. */

const MARIA_150: DecisionInputs = {
  application: { amountCentavos: 15_000_000, tenorMonths: 24, declaredMonthlyIncomeCentavos: 8_500_000, birthDate: '1992-05-14', asOfDate: '2026-12-01' },
  bureau: { status: 'answered', response: { fileDepth: 'FULL', monthlyObligationsCentavos: 500_000, existingDefault: false, recentMissedPayment: false, simulated: true } },
  kycAml: { status: 'answered', response: { sanctionsMatch: false, simulated: true } },
  core: { status: 'answered', response: { yearsAsCustomer: 6, stableSalaryInflow: true, simulated: true } },
};

/** A record as stored for these inputs by ruleset-v1 / scorecard-v1, with optional changes. */
function stored(changes: Partial<DecisionRecord> = {}): DecisionRecord {
  const r = decide(MARIA_150, { ruleset: 'ruleset-v1', scorecard: 'scorecard-v1' });
  return {
    id: 'rec-1',
    caseId: 'case-1',
    rulesetVersion: 'ruleset-v1',
    scorecardVersion: 'scorecard-v1',
    inputs: MARIA_150,
    ruleResults: r.ruleResults,
    dtiNumerator: r.dti?.numerator ?? null,
    dtiDenominator: r.dti?.denominator ?? null,
    score: r.score,
    grade: r.grade,
    outcome: r.outcome,
    reasonCodes: r.reasonCodes,
    requestId: 'req-1',
    decidedAt: new Date('2026-12-01T01:00:00Z'),
    ...changes,
  } as DecisionRecord;
}

describe('replay check', () => {
  it('D8: a stored decision replays identically', () => {
    expect(replayMatches(stored())).toBe(true);
  });

  it('D8: a stored result that differs from its replay is reported', () => {
    expect(replayMatches(stored({ score: 745 }))).toBe(false);
    expect(replayMatches(stored({ outcome: 'REFERRED' }))).toBe(false);
    expect(replayMatches(stored({ reasonCodes: ['THIN_FILE'] }))).toBe(false);
    expect(replayMatches(stored({ dtiNumerator: '1' }))).toBe(false);
  });

  it('D8: a record with an unknown version reports no match instead of failing', () => {
    expect(replayMatches(stored({ rulesetVersion: 'ruleset-v9' }))).toBe(false);
  });
});
