# ADR-004: Deterministic, versioned decision engine with append-only decision records

Status: Accepted (2026-11-28). Amended 2026-11-29 (change close-audit-gaps): R3 clarified, one record per decision run.

## Context

Credit Risk needs every decision to be consistent, explainable and reproducible.
The PRD layers policy rules, an AI score, and decision bands. We decided not to
put any AI model in the decision path: an LLM reading personal data to judge
eligibility is not explainable, not reproducible, and a privacy risk.

## Decision

- R1: The engine is a pure function: `decide(inputs, ruleSet, scorecard)
  → outcome`. It does no I/O, reads no clock, and calls no random function.
  Provider calls happen before it and their results are passed in as inputs.
- R2: Rule set and scorecard are versioned constants in code (`ruleset-v1`,
  `scorecard-v1`). Changing a threshold means a new version; old versions stay
  in the code so old decisions can be replayed.
- R3: Each decision is stored as one record: the full inputs snapshot (including
  provider responses and the as-of date used for age), rule-set and scorecard
  versions, each rule's pass/fail result, score, grade, reason codes, outcome,
  and timestamp. Amended 2026-11-29 (close-audit-gaps): one record per decision
  run; a case decided again after a provider outage (AC X3, A-79) keeps every
  record, and the case shows the latest with a replay check.
- R4: Decision records are append-only. No endpoint or repository method
  updates or deletes them. A re-decision creates a new record.
- R5: A replay function re-runs the stored inputs through the stored versions;
  a test asserts the result equals the stored outcome (D8).
- R6: Knockouts run first and short-circuit scoring (score is null).
- R7: Provider failure is an input ("bureau unavailable"), handled by the
  precedence in docs/domain.md §5.5: it refers, never declines.

## Alternatives considered

- **LLM or ML scoring:** rejected on explainability, reproducibility and privacy.
  The scorecard plays the role of the PRD's cold-start expert scorecard
  (LND-AIS-004).
- **Rules editable in the database:** closer to PRD P1 (configurability), but
  needs maker-checker versioning and a UI (F8). Deferred.
- **Storing only the outcome and recomputing on demand:** breaks as soon as
  inputs or rules change.

## Consequences

- Easier: every decision can be explained line by line and replayed in a test.
- Harder: changing a rule is a code change and a deploy, not configuration.
- Reconsider if: credit risk users must change rules without a release, which
  means building versioned rule configuration under maker-checker (PRD LND-DEC-003).
