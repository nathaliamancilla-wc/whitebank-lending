# Proposal: close-audit-gaps

## Why

The pre-submission audit (`docs/VERIFICATION.md`, 29 Nov 2026) found every
required capability met, but two gaps weaken the failure and reproducibility
stories the panel will look at:

1. **A referral caused by a provider outage can only end in a decline.** With
   the bureau or core down, the case is referred with no score (correct, X1),
   but A-45 then allows only a decline recommendation, and "Run decision"
   answers 409 on a decided case. A good applicant who applied during an
   outage can never be approved, even after the provider is back.
2. **Replay is proven only inside tests.** The decision record can be
   replayed (D8), but nothing in the API or console shows it, so a reviewer
   cannot see reproducibility in the product.

## What Changes

- **Decide again after an outage (new AC X3).** `POST /cases/:id/decision/rerun`
  lets the loan officer who created a case decide it again when:
  - it is `REFERRED`,
  - its latest decision carries `BUREAU_UNAVAILABLE`, `AML_UNAVAILABLE` or
    `CORE_UNAVAILABLE`, and
  - no recommendation has been made on it yet.

  The engine runs again with fresh provider calls, the same application
  fields and the same as-of date (the application date), and the current
  rule-set and scorecard versions. A new decision record is appended (the
  first one stays, append-only), and the case moves in the same transaction:
  - `REFERRED → APPROVED` with action `DECISION_RERUN_AUTO_APPROVED`
  - `REFERRED → AUTO_DECLINED` with action `DECISION_RERUN_AUTO_DECLINED`
    (only a knockout or a score below 600 found by the new answers; a provider
    failure still never declines, non-negotiable 9)
  - `REFERRED → REFERRED` with action `DECISION_RERUN_REFERRED` (still
    referred, for example a provider is still down, or a real referral trigger)

  Anything else gets 409 and changes nothing. Other officers get 404 and
  other roles get 403.
- **The case view shows the replay check and earlier decisions.**
  - `decision.replay` reports whether re-running the stored inputs through the
    stored versions gives the identical result (D8).
  - `earlierDecisions` lists superseded decisions (outcome, reasons, versions,
    time), oldest first.
  - `referral.canDecideAgain` says whether the rerun conditions hold.
- **Console:**
  - The referral card of an eligible case explains that a provider was
    unavailable, with a "Decide again" button and a confirm dialog (U1), for
    the creating officer.
  - The decision card shows "Replay check: identical" (or a warning) and
    lists earlier decisions.
  - History labels for the three new actions.
- **Docs:**
  - AC X3 added.
  - A-79 narrows A-45: the decline-only rule still applies to an ungraded
    referral, but an outage referral can first be decided again.
  - docs/domain.md §5.5, §6, §9 updated.
  - ADR-004 gets a dated amendment line for R3: one record per decision run; a case shows its latest.
  - docs/VERIFICATION.md gaps marked done.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `credit-decision`:
  - decision records are one per run, not one per case;
  - new requirement: an outage referral can be decided again;
  - new requirement: the case shows the replay check and earlier decisions.
- `referral-approval`: the decline-only rule for ungraded referrals now names
  the rerun as the way out of an outage referral.
- `case-lifecycle`: a referred case moves to a decision only by deciding again (three action-gated moves from `REFERRED`; the general transition table is unchanged).
- `staff-console`: deciding again asks first; the decision card shows the
  replay check and earlier decisions.

## Acceptance criteria

X1, X3 (new), D8, B6, B7, R4, U1.

## Modules that change

- `apps/api/src/cases/` (controller route, `CaseDecisionService.redecide`,
  transitions, case view, referral view)
- `apps/api/src/decision/` (`replay` reused, unavailable-code list)
- `apps/backoffice/src/app/cases/[id]/` (referral and decision cards),
  `apps/backoffice/src/lib/` (history labels, case types, next step)
- docs

No migration: decision records were never unique per case (index
`ix_decision_record_case_decided`, readers already take the latest).

## ADR rules relied on

- ADR-004 R1 (pure engine), R2 (versions kept for replay), R3 (record
  contents), R4 (append-only), R5 (replay), R7 (provider failure is an input)
- ADR-002 R4 (deny by default), R8 (UI hides, API decides)
- ADR-005 R4 (fault switches by the testing account)

## Out of scope and assumptions

- Re-running an auto-approved, auto-declined or normally referred case
  (overrides of auto-decided cases stay deferred, domain §11).
- Re-running after a recommendation exists. The officer has already acted;
  the approver decides.
- Automatic re-runs when a provider recovers (no background jobs in this MVP).
- A-79 (Claude, under Nathalia's "do the gaps", 29 Nov 2026; confirmed by Nathalia, "ok continue", 30 Nov 2026):
  - the rerun keeps the original as-of date, so age is judged on the
    application date;
  - each rerun appends a record, even while the provider is still down;
  - the officer may rerun as often as the conditions hold.
