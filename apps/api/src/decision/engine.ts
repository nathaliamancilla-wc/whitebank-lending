import type { CoreRelationship, CreditBureauReport, KycAmlScreening, ProviderFailure } from '@whitebank/contracts';
import { dtiFraction, type Fraction, isAbovePercent, isBelowPercent } from '../common/money';
import type { ReasonCode } from './reason-codes';
import { RULESETS, type Ruleset } from './ruleset-v1';
import { clampScore, type Grade, gradeFor, SCORECARDS, type Scorecard } from './scorecard-v1';

/** A provider's part of the inputs: its answer, or why there is none. */
export type ProviderResult<T> = { status: 'answered'; response: T } | { status: 'unavailable'; reason: ProviderFailure };

/** Everything the engine decides on (ADR-004 R3). Stored as the inputs snapshot. */
export interface DecisionInputs {
  application: {
    amountCentavos: number;
    tenorMonths: number;
    declaredMonthlyIncomeCentavos: number;
    /** `YYYY-MM-DD` */
    birthDate: string;
    /** `YYYY-MM-DD`, the application date in Asia/Manila (A-31). */
    asOfDate: string;
  };
  bureau: ProviderResult<CreditBureauReport>;
  kycAml: ProviderResult<KycAmlScreening>;
  core: ProviderResult<CoreRelationship>;
}

export interface DecisionVersions {
  ruleset: string;
  scorecard: string;
}

export type KnockoutRule = 'AGE' | 'SANCTIONS' | 'EXISTING_DEFAULT' | 'DTI_CAP';
export type RuleOutcome = 'pass' | 'fail' | 'not_evaluated';
export type DecisionOutcome = 'AUTO_APPROVED' | 'REFERRED' | 'AUTO_DECLINED';

export interface DecisionResult {
  outcome: DecisionOutcome;
  score: number | null;
  grade: Grade | null;
  /** Exact DTI as decimal strings (JSON-safe), or null without a bureau answer. */
  dti: { numerator: string; denominator: string } | null;
  ruleResults: { rule: KnockoutRule; result: RuleOutcome }[];
  reasonCodes: ReasonCode[];
}

/** Whole years from `birthDate` to `onDate`, from their date parts (no clock). */
export function ageOn(birthDate: string, onDate: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [y, m, d] = onDate.split('-').map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

/**
 * The automated decision (docs/domain.md §5, add-credit-decision design D3). A
 * pure function: no clock, randomness, I/O or AI (ADR-004 R1). Knockouts run
 * first and a score never overrides them (non-negotiable 6); a provider
 * failure refers and never declines (non-negotiable 9, A-33).
 */
export function decide(inputs: DecisionInputs, versions: DecisionVersions): DecisionResult {
  const rules = RULESETS[versions.ruleset];
  const card = SCORECARDS[versions.scorecard];
  if (!rules || !card) throw new Error(`Unknown decision versions ${versions.ruleset} / ${versions.scorecard}.`);

  const { application: app } = inputs;
  const bureau = inputs.bureau.status === 'answered' ? inputs.bureau.response : null;
  const aml = inputs.kycAml.status === 'answered' ? inputs.kycAml.response : null;
  const core = inputs.core.status === 'answered' ? inputs.core.response : null;

  const dti: Fraction | null = bureau
    ? dtiFraction({
        obligationsCentavos: bureau.monthlyObligationsCentavos,
        principalCentavos: app.amountCentavos,
        tenorMonths: app.tenorMonths,
        incomeCentavos: app.declaredMonthlyIncomeCentavos,
        monthlyRateBp: rules.dtiMonthlyRateBp,
      })
    : null;
  const dtiOut = dti ? { numerator: dti.numerator.toString(), denominator: dti.denominator.toString() } : null;

  // 1. Knockouts, in domain §5.2 order, on whatever data is available.
  const age = ageOn(app.birthDate, app.asOfDate);
  const knockouts: { rule: KnockoutRule; result: RuleOutcome; code: ReasonCode }[] = [
    { rule: 'AGE', code: 'AGE_OUT_OF_RANGE', result: age < rules.minAge || age > rules.maxAge ? 'fail' : 'pass' },
    { rule: 'SANCTIONS', code: 'SANCTIONS_MATCH', result: !aml ? 'not_evaluated' : aml.sanctionsMatch ? 'fail' : 'pass' },
    { rule: 'EXISTING_DEFAULT', code: 'EXISTING_DEFAULT', result: !bureau ? 'not_evaluated' : bureau.existingDefault ? 'fail' : 'pass' },
    { rule: 'DTI_CAP', code: 'DTI_ABOVE_CAP', result: !dti ? 'not_evaluated' : isAbovePercent(dti, rules.dtiCapPercent) ? 'fail' : 'pass' },
  ];
  const ruleResults = knockouts.map(({ rule, result }) => ({ rule, result }));
  const failed = knockouts.filter((k) => k.result === 'fail');
  if (failed.length > 0) {
    return { outcome: 'AUTO_DECLINED', score: null, grade: null, dti: dtiOut, ruleResults, reasonCodes: failed.map((k) => k.code) };
  }

  // Score needs both bureau and core data.
  const score = bureau && core && dti ? scoreOf(bureau, core, dti, card) : null;
  const grade = score === null ? null : gradeFor(score, card);
  const triggers = referralTriggers(app.amountCentavos, bureau, dti, score, rules);

  // 2. A provider is unavailable: refer with its code(s), then every trigger still checkable.
  const unavailable: ReasonCode[] = [];
  if (!bureau) unavailable.push('BUREAU_UNAVAILABLE');
  if (!aml) unavailable.push('AML_UNAVAILABLE');
  if (!core) unavailable.push('CORE_UNAVAILABLE');
  if (unavailable.length > 0) {
    return { outcome: 'REFERRED', score, grade, dti: dtiOut, ruleResults, reasonCodes: [...unavailable, ...triggers] };
  }

  // From here every provider answered, so score, bureau and dti are present.
  const s = score as number;
  const b = bureau as CreditBureauReport;
  const f = dti as Fraction;

  // 3. Score below 600: decline with the negative factors present (A-32).
  if (s < rules.declineBelowScore) {
    const negatives: ReasonCode[] = [];
    if (!isBelowPercent(f, 45)) negatives.push('HIGH_DTI');
    if (b.recentMissedPayment) negatives.push('RECENT_MISSED_PAYMENT');
    if (b.fileDepth === 'NONE') negatives.push('NO_BUREAU_FILE');
    return { outcome: 'AUTO_DECLINED', score, grade, dti: dtiOut, ruleResults, reasonCodes: ['SCORE_BELOW_THRESHOLD', ...negatives] };
  }

  // 4. Grey zone or any trigger: refer with every trigger's code.
  if (triggers.length > 0) return { outcome: 'REFERRED', score, grade, dti: dtiOut, ruleResults, reasonCodes: triggers };

  // 5. Auto-approve.
  return { outcome: 'AUTO_APPROVED', score, grade, dti: dtiOut, ruleResults, reasonCodes: [] };
}

function scoreOf(bureau: CreditBureauReport, core: CoreRelationship, dti: Fraction, card: Scorecard): number {
  let raw = card.base;
  raw += card.pointsPerYearAsCustomer * Math.min(core.yearsAsCustomer, card.maxYearsCounted);
  raw += card.bureauFile[bureau.fileDepth];
  const band = card.dtiBands.find((b) => isBelowPercent(dti, b.belowPercent));
  raw += band ? band.points : card.dtiOtherwisePoints;
  if (core.stableSalaryInflow) raw += card.stableSalaryInflow;
  if (bureau.recentMissedPayment) raw += card.recentMissedPayment;
  return clampScore(raw, card);
}

/** Referral triggers in domain §5.4 order, each only when its data is available. */
function referralTriggers(
  amountCentavos: number,
  bureau: CreditBureauReport | null,
  dti: Fraction | null,
  score: number | null,
  rules: Ruleset,
): ReasonCode[] {
  const codes: ReasonCode[] = [];
  if (score !== null && score >= rules.declineBelowScore && score < rules.approveFromScore) codes.push('SCORE_GREY_ZONE');
  if (bureau?.fileDepth === 'THIN') codes.push('THIN_FILE');
  if (bureau?.fileDepth === 'NONE') codes.push('NO_BUREAU_FILE');
  if (dti && isAbovePercent(dti, rules.dtiReferPercent)) codes.push('DTI_ABOVE_40');
  if (amountCentavos > rules.autoApprovalLimitCentavos) codes.push('AMOUNT_ABOVE_AUTO_LIMIT');
  return codes;
}
