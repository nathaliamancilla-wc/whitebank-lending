import { Logger } from '@nestjs/common';
import type { BureauFileDepth } from '@whitebank/contracts';
import { formatPercentOneDecimal } from '../common/money';
import type { DecisionRecord } from '../decision/decision-record.entity';
import type { DecisionOutcome, DecisionResult, KnockoutRule, RuleOutcome } from '../decision/engine';
import { replay } from '../decision/replay';
import { REASON_LABELS, type ReasonCode, RULE_LABELS } from '../decision/reason-codes';
import type { Grade } from '../decision/scorecard-v1';

/**
 * What each simulated provider returned for the decision, copied field by
 * field from the stored inputs snapshot (align-with-brief design D1). Null
 * when the provider was unavailable. Never logged (non-negotiable 13).
 */
export interface ProviderDataView {
  bureau: { fileDepth: BureauFileDepth; monthlyObligationsCentavos: number; existingDefault: boolean; recentMissedPayment: boolean } | null;
  kycAml: { sanctionsMatch: boolean } | null;
  core: { yearsAsCustomer: number; stableSalaryInflow: boolean } | null;
}

/** The latest decision as the case view shows it (design D10). DTI is a string, never a float. */
export interface DecisionView {
  outcome: DecisionOutcome;
  score: number | null;
  grade: Grade | null;
  dtiPercent: string | null;
  reasons: { code: ReasonCode; label: string }[];
  ruleResults: { rule: KnockoutRule; label: string; result: RuleOutcome }[];
  providers: { bureau: 'answered' | 'unavailable'; kycAml: 'answered' | 'unavailable'; core: 'answered' | 'unavailable' };
  providerData: ProviderDataView;
  rulesetVersion: string;
  scorecardVersion: string;
  decidedAt: string;
  /**
   * Whether re-running the stored inputs through the stored versions gives the
   * identical outcome, score, grade, DTI, rule results and reason codes (D8,
   * close-audit-gaps design D6). Worked out on every read.
   */
  replay: { identical: boolean };
  simulated: true;
}

/** A decision the case has superseded by deciding again (X3, design D7). */
export interface EarlierDecisionView {
  outcome: DecisionOutcome;
  reasons: { code: ReasonCode; label: string }[];
  rulesetVersion: string;
  scorecardVersion: string;
  decidedAt: string;
}

/**
 * Replays a stored record and compares it field by field with what was stored
 * (ADR-004 R5). An unregistered version cannot be replayed, so it reports
 * `false`; the case read never fails because of it.
 */
const replayLogger = new Logger('ReplayCheck');

export function replayMatches(r: DecisionRecord): boolean {
  let again: DecisionResult;
  try {
    again = replay({ inputs: r.inputs, rulesetVersion: r.rulesetVersion, scorecardVersion: r.scorecardVersion });
  } catch {
    // IDs only (non-negotiable 13): never the inputs.
    replayLogger.warn(`replay check could not run case=${r.caseId} record=${r.id} versions=${r.rulesetVersion}/${r.scorecardVersion}`);
    return false;
  }
  const storedDti = r.dtiNumerator === null || r.dtiDenominator === null ? null : { numerator: String(r.dtiNumerator), denominator: String(r.dtiDenominator) };
  // Rule results are compared as (rule, result) pairs, so jsonb key order never matters.
  const pairs = (xs: { rule: string; result: string }[]) => xs.map((x) => `${x.rule}=${x.result}`).join(',');
  const identical =
    again.outcome === r.outcome &&
    again.score === r.score &&
    again.grade === r.grade &&
    (again.dti?.numerator ?? null) === (storedDti?.numerator ?? null) &&
    (again.dti?.denominator ?? null) === (storedDti?.denominator ?? null) &&
    pairs(again.ruleResults) === pairs(r.ruleResults) &&
    again.reasonCodes.join(',') === r.reasonCodes.join(',');
  if (!identical) replayLogger.warn(`replay check does not match case=${r.caseId} record=${r.id}`);
  return identical;
}

export function toEarlierDecisionView(r: DecisionRecord): EarlierDecisionView {
  return {
    outcome: r.outcome,
    reasons: r.reasonCodes.map((code) => ({ code, label: REASON_LABELS[code] })),
    rulesetVersion: r.rulesetVersion,
    scorecardVersion: r.scorecardVersion,
    decidedAt: r.decidedAt.toISOString(),
  };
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
    providerData: providerDataFrom(r.inputs),
    rulesetVersion: r.rulesetVersion,
    scorecardVersion: r.scorecardVersion,
    decidedAt: r.decidedAt.toISOString(),
    replay: { identical: replayMatches(r) },
    simulated: true,
  };
}

/** Named fields only, so a field a future snapshot adds never shows without a deliberate change (D1). */
function providerDataFrom(inputs: DecisionRecord['inputs']): ProviderDataView {
  const b = inputs.bureau.status === 'answered' ? inputs.bureau.response : null;
  const k = inputs.kycAml.status === 'answered' ? inputs.kycAml.response : null;
  const c = inputs.core.status === 'answered' ? inputs.core.response : null;
  return {
    bureau: b
      ? { fileDepth: b.fileDepth, monthlyObligationsCentavos: b.monthlyObligationsCentavos, existingDefault: b.existingDefault, recentMissedPayment: b.recentMissedPayment }
      : null,
    kycAml: k ? { sanctionsMatch: k.sanctionsMatch } : null,
    core: c ? { yearsAsCustomer: c.yearsAsCustomer, stableSalaryInflow: c.stableSalaryInflow } : null,
  };
}
