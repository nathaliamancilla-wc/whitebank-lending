import { formatPercentOneDecimal } from '../common/money';
import type { DecisionRecord } from '../decision/decision-record.entity';
import type { DecisionOutcome, KnockoutRule, RuleOutcome } from '../decision/engine';
import { REASON_LABELS, type ReasonCode, RULE_LABELS } from '../decision/reason-codes';
import type { Grade } from '../decision/scorecard-v1';

/** The latest decision as the case view shows it (design D10). DTI is a string, never a float. */
export interface DecisionView {
  outcome: DecisionOutcome;
  score: number | null;
  grade: Grade | null;
  dtiPercent: string | null;
  reasons: { code: ReasonCode; label: string }[];
  ruleResults: { rule: KnockoutRule; label: string; result: RuleOutcome }[];
  providers: { bureau: 'answered' | 'unavailable'; kycAml: 'answered' | 'unavailable'; core: 'answered' | 'unavailable' };
  rulesetVersion: string;
  scorecardVersion: string;
  decidedAt: string;
  simulated: true;
}

export function toDecisionView(r: DecisionRecord): DecisionView {
  return {
    outcome: r.outcome,
    score: r.score,
    grade: r.grade,
    dtiPercent:
      r.dtiNumerator !== null && r.dtiDenominator !== null
        ? formatPercentOneDecimal({ numerator: BigInt(r.dtiNumerator), denominator: BigInt(r.dtiDenominator) })
        : null,
    reasons: r.reasonCodes.map((code) => ({ code, label: REASON_LABELS[code] })),
    ruleResults: r.ruleResults.map((x) => ({ rule: x.rule, label: RULE_LABELS[x.rule], result: x.result })),
    providers: { bureau: r.inputs.bureau.status, kycAml: r.inputs.kycAml.status, core: r.inputs.core.status },
    rulesetVersion: r.rulesetVersion,
    scorecardVersion: r.scorecardVersion,
    decidedAt: r.decidedAt.toISOString(),
    simulated: true,
  };
}
