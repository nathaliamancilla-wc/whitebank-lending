# Proposal: align-with-brief

## Why

On 2026-11-29 Nathalia asked for a re-review of the app against the four
source documents: the PRD, the Workflow Port Kit (workflow and reference
stack), the prototype and the challenge mechanics. Where they are silent, the
recorded assumptions stand. Three read-only audits found:

- **Two behaviour gaps in the slice.**
  - The case page never shows what the simulated bureau, KYC/AML and core
    returned. The inputs snapshot is stored (D8) but stays invisible, so the
    reviewer can't see the bureau summary (PRD F2 step 2) and the video
    can't show the decision record's inputs.
  - An approver's decline carries free text only, but the PRD wants a
    standard reason code on every decline and on every override of a
    recommendation.
- **Smaller fixes.**
  - History labels don't say the core and the disbursement are simulated
    (PRD: simulated output is labelled in the audit log).
  - Offer rates ignore the case's product configuration version (PRD: an
    in-flight case keeps its version).
  - Two of the four console forms don't use react-hook-form with Zod.
  - CI runs every job on every PR (Port Kit: only the jobs a diff touches).
  - Eight scenarios have no GIVEN step (config rule).
- **Unrecorded deviations and deferrals.**
  - The offer is calculated by lending, not by the core's calculation API.
  - No shadcn/Radix, no shared `packages/ui`.
  - Several PRD and prototype items are missing from domain §11.
- **Stale or thin docs.**
  - README:
    - says six demo users;
    - has no known-limitations list;
    - has no docs index;
    - has no note on duplicate protection.
  - ADR-003 names `application_id`.
  - ADR-005 R2 says "lint", but a unit test is what enforces it.

Nathalia: "fix whatever they find". On the verifier's escalation she chose
the five decline codes, required on every approver decline (A-72), and
approved the ADR edits (ADR-001 R6/R8, ADR-005 R2, ADR-006).

## What Changes

- **Decision provider data on the case** (credit-decision, ADDED):
  - The case view's decision gains `providerData`: bureau file depth,
    obligations, default and missed-payment flags; the sanctions result;
    years as customer and stable salary inflow. All are read from the stored
    inputs, and a provider that was unavailable has `null`.
  - The console's Providers list shows these facts under each provider,
    next to the existing "Simulated provider data" label.
- **Approver decline reason code** (referral-approval, MODIFIED):
  - `POST /cases/:id/referral/decline` requires a `reasonCode`, one of:
    - `CAPACITY_TO_REPAY`
    - `CREDIT_HISTORY`
    - `INSUFFICIENT_INFORMATION`
    - `OUTSIDE_POLICY`
    - `OTHER`
  - It still requires the 1–500 character reason.
  - The code is stored on `referral_decision`, through a new migration and a
    new column. Older declines keep `NULL`, and a `NOT VALID` check applies
    the rule to new rows.
  - The approver's decision in the case view shows the code and its label.
  - The console's decline needs a code and a reason before "Decline" is
    enabled.
- **History labels** (staff-console, ADDED): booking and disbursement entries
  name the simulated core or disbursement.
- **Offer rates by product configuration version**: `offer-terms.ts` looks up
  the rate table of the case's `productConfigVersion`. `v1` is unchanged.
- **Forms**:
  - The recommendation form, the approver's decline and the booking
    checklist and reject reason move to react-hook-form with Zod.
  - No behaviour changes except the decline code.
- **CI**: on pull requests, a `changes` job skips `verify` when only docs,
  specs, `.claude/` or Markdown changed. `security` always runs, and pushes
  to `main` run everything.
- **Spec hygiene**: GIVEN steps added to 8 scenarios (staff-auth ×6,
  platform-health, access-control). The wording only; behaviour is
  unchanged.
- **Docs**:
  - ADR-001:
    - R6 says the stored schedule is a booking-time snapshot;
    - new R8 records the offer quote stand-in;
    - "Alternatives" corrected.
  - ADR-003: names corrected to `case_id` and `<caseId>`.
  - ADR-005 R2: names the unit test.
  - New ADR-006, "Deviations from the reference stack".
  - domain §6: decline codes.
  - domain §11: added deferrals.
  - New assumptions A-71 to A-77.
  - README:
    - seven accounts, as a table;
    - docs index;
    - "How duplicates are prevented";
    - "Known limitations";
    - Node 26 note;
    - "Deployment" placeholder.
  - `.env.example`: count of seeded users.
  - AGENTS.md: allowed commit scopes.
  - Evidence log line.

## Acceptance criteria

D8 and V1 (provider data), V3, U1 and B5 (decline code, console decline, the database check), B5
(offer rates by version), U3
(history labels), X1 (unavailable provider shows no data). R1 and R6
scenarios get their GIVEN steps only.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `credit-decision`: ADDED "A decided case shows the provider data its
  decision used".
- `referral-approval`: MODIFIED:
  - "Any approver declines a recommended case with a reason" (reason code);
  - "Console review actions are confirmed" (decline needs a code);
  - "The recommender can never approve" (the R5 decline wording);
  - "The database ties an approval to its recommendation" (a new B5
    scenario: a decline without a code is refused).
- `staff-console`: ADDED "History names the simulated services".
- `loan-offers`: MODIFIED "An approved case shows its offer" (rates come
  from the case's product configuration version; a B5 scenario), added after
  the spec review.
- `staff-auth`, `platform-health`, `access-control`: MODIFIED for GIVEN steps
  only.

## Impact

- **API**:
  - `cases/decision.view.ts` (provider data);
  - `referrals/` (DTO, service, entity, labels);
  - `cases/case-referral.view.ts` (decline code in the view);
  - `offers/offer-terms.ts` and `cases/product.ts` (rates by version);
  - new migration `AddReferralDeclineReasonCode` in `database/migrations/`.
- **Console**:
  - `decision-section.tsx`;
  - `approval-actions.tsx`;
  - `recommendation-form.tsx`;
  - `booking-section.tsx`;
  - `lib/cases.ts` (types, labels);
  - `lib/history-labels.ts`.
- **CI**: `.github/workflows/ci.yml`.
- **Tests**:
  - new tests for each new scenario;
  - the e2e decline helper sends a `reasonCode`;
  - the console V3 decline test picks a code.

  These are test plumbing for the new required field. Each changed test is
  named in its commit.

## ADR rules relied on

- ADR-001 R1, R5, R6;
- ADR-002 R4 (deny by default; the decline route keeps `@Roles('APPROVER')`);
- ADR-003 R3;
- ADR-004 R1 (the decision record's inputs snapshot; reading it changes
  nothing);
- ADR-005 R1, R2.

## Out of scope

Each item below is recorded instead:
- **Deployment to the dev environment:** it needs details from Nathalia. The
  README gets a placeholder.
- **A `quoteLoan` method on the core port:** recorded as ADR-001 R8, A-71.
- **Borrower-safe decline wording:** A-75, deferred with the borrower app.
- **Approver counter-offer and escalation:** A-73.
- **Confirm dialog on application submit:** A-74.
- **Fraud check and other missing referral triggers, consent, and the
  reconciliation report:** domain §11.
- **Tenant ID, and the prototype's withdraw, return-to-analyst, team queue,
  credit memo, disbursements list and global search:** domain §11.
- **Compliance, credit-risk and branch roles:** domain §11.
- **Editing the bodies of merged PRs #5–#8:** done on GitHub, not in the repo.
