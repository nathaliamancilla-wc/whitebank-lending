/**
 * Rule set v1 (docs/domain.md §5.2, §5.4, §5.5). Versioned constants: changing
 * a threshold means a new version, and this one stays for replay (ADR-004 R2).
 */
export const RULESET_V1 = {
  version: 'ruleset-v1',
  minAge: 21,
  maxAge: 65,
  /** Knockout when DTI is above this percent. */
  dtiCapPercent: 60,
  /** Referral trigger when DTI is above this percent (and not above the cap). */
  dtiReferPercent: 40,
  /** ₱300,000. Above this, a good score is still referred. */
  autoApprovalLimitCentavos: 30_000_000,
  /** DTI uses the grade C rate, the highest approvable (A-06): 1.6% = 160 bp per month. */
  dtiMonthlyRateBp: 160,
  /** Below this score: auto-decline. */
  declineBelowScore: 600,
  /** From this score: no grey-zone referral. */
  approveFromScore: 700,
} as const;

export type Ruleset = typeof RULESET_V1;

export const RULESETS: Readonly<Record<string, Ruleset>> = { [RULESET_V1.version]: RULESET_V1 };
