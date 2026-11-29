# Tasks: align-with-brief

## Ground rules

- Interfaces first, then implementation, then tests (AGENTS.md).
- Existing tests keep every assertion, except where the decline's new
  required `reasonCode` changes them:
  - The e2e decline helper (`apps/api/test/referrals.ts`) and the direct
    decline calls send a `reasonCode`. This is test plumbing for the new
    field.
  - The console V3 decline test picks a code before the button is enabled.
    The behaviour changed.

  Each changed test is named in the commit that changes it.
- Never edit an applied migration. Don't run prettier on existing files.
- After each group: the API and console tests, typecheck and lint green.

## 1. Decision provider data (D1)

- [x] 1.1 Add `providerData` to `DecisionView` in
  `apps/api/src/cases/decision.view.ts`, built from `inputs` with named
  fields only (`null` when unavailable). Mirror the type in
  `apps/backoffice/src/lib/cases.ts`.
- [x] 1.2 Console: show the facts under each provider in
  `decision-section.tsx` (D1 wording). Keep the "Simulated provider data"
  label.
- [x] 1.3 Tests:
  - e2e `D8: Joel's referral shows the bureau, screening and core data`;
  - e2e `X1: an unavailable provider shows no data` (bureau outage set by
    Test Admin);
  - console `V1: the console shows the provider data, labelled simulated`.

## 2. Approver decline reason code (D2)

- [x] 2.1 Add `referrals/decline-reasons.ts` (codes and labels). Add
  `reasonCode` to `ReferralDecision`, `DeclineReferralDto` (`@IsIn`, message
  "Choose a reason code for this decline.") and the referral view's
  `decision` (`reasonCode`, `reasonLabel`). Mirror the types and options in
  `lib/cases.ts`.
- [x] 2.2 Add migration `AddReferralDeclineReasonCode` (D2 SQL, `down` in
  reverse order) and register it in the migration list.
- [x] 2.3 The service stores the code when declining.
- [x] 2.4 Console `approval-actions.tsx`:
  - a react-hook-form form with a Zod schema, holding the Select and the
    reason;
  - "Decline" disabled until the form is valid;
  - sends `{ reasonCode, reason }`.

  The referral section shows the decline code's label.
- [x] 2.5 Tests:
  - update the e2e decline helper and direct calls (plumbing);
  - V3 "Rina confirms an officer's decline" asserts the code and label;
  - new e2e `V3: a decline needs a known reason code`;
  - migration e2e: up then down then up leaves the column in place;
  - e2e `B5: the database refuses a decline without a reason code`;
  - the existing V4, B7 and R5 decline calls send a code through the helper
    (scenario wording updated);
  - the P4 decline test sends a valid `reasonCode`, so its 400 comes only
    from `decidedBy`;
  - console `U1: declining needs a reason code and a reason before its
    dialog sends`, with the existing V3 console decline test updated; a
    console assertion that a decided case shows the decline code's label.

## 3. History labels, offer rates, forms (D3–D5)

- [x] 3.1 Change the four labels in `lib/history-labels.ts`. Add console test
  `U3: booking history entries say simulated`.
- [x] 3.2 Add `MONTHLY_RATE_BP_BY_VERSION` to `cases/product.ts`.
  `offerTermsFor` reads the case's `productConfigVersion` (`Object.hasOwn`).
  Unit tests `B3: v1 offer rates are unchanged` and `B3: an unknown product
  version (including "constructor") throws` (renamed to B5 in 6.4).
- [x] 3.3 Move `recommendation-form.tsx` to react-hook-form with Zod (D5).
  Every existing recommendation test passes unchanged.
- [x] 3.4 Move the booking checklist and reject reason in
  `booking-section.tsx` to react-hook-form with Zod. Every existing booking
  test passes unchanged.

## 4. CI (D6)

- [x] 4.1 Add the `changes` job and the `verify` condition to
  `.github/workflows/ci.yml`. `security` stays unconditional.
- [x] 4.2 Verify on the PR: the PR changes code, so `verify` runs. Record in
  verification.md the `changes` output and why a docs-only diff skips it
  (the path list in D6).

## 5. Docs (D7)

ADR-001, ADR-005 and ADR-006 get the line "approved by Nathalia (2026-11-29)"
(D7). The ADR-003 naming fix is not attributed to her (6.5).

- [x] 5.1 ADR-001:
  - R6 says the stored schedule is a read-only snapshot taken at booking;
  - add R8 (offer quote stand-in, A-71);
  - correct "switching later changes only the simulator".
- [x] 5.2 ADR-003: rename `application_id` to `case_id` and `<applicationId>`
  to `<caseId>`.
- [x] 5.3 ADR-005 R2: enforced by `decision/no-simulator-imports.spec.ts` and
  review. Check R7's cross-reference to ADR-001 R6 still reads right after
  5.1, and point it at R8 too if needed.
- [x] 5.4 Add ADR-006 "Deviations from the reference stack" (R1–R6).
- [x] 5.5 domain.md:
  - §6: the decline reason codes;
  - §11: add the fraud check and the fraud/identity, related-party and
    policy-exception referral triggers;
  - §11: the blacklist knockout, consent capture and the reconciliation
    report;
  - §11: tenant ID on records, withdraw, return to analyst, team queue (pick
    and reassign), credit memo, disbursements list and global search;
  - §11: the compliance/audit, credit-risk and branch-officer roles and
    screens (per-case history is the audit trail);
  - §11: approver counter-offer and escalation, and borrower-safe decline
    wording.
- [x] 5.6 docs/assumptions.md: A-71 to A-77.
- [x] 5.7 README:
  - seven seeded accounts, as a table with role and authority;
  - "Design and evidence" index (ADRs, domain, assumptions, AC, specs,
    evidence log);
  - "How duplicates are prevented" (ADR-003, tests B4 and X2);
  - "Known limitations";
  - Node 26 note;
  - "Deployment" placeholder.
- [x] 5.8 `.env.example`: seven seeded users. AGENTS.md: the allowed commit
  scopes (module names plus `docs`, `openspec`, `ci`, `workflow`).
- [x] 5.9 verification.md with a Chrome walk (decision provider data, an
  approver's decline with a code, history labels), plus an evidence-log line.

## 6. Review round fixes

Nothing in the two fresh reviews (spec review, code review) was blocking.
Nathalia asked for every finding to be fixed.

- [x] 6.1 `AddReferralDeclineReasonCode.down` refuses while any
  `referral_decision.reason_code` is set (design D2). The migration is not
  merged yet, so its `down` is corrected in place under A-69; `up` is
  unchanged. e2e:
  `B5: the decline reason code migration refuses to undo while codes are stored`.
  It inserts its coded decline inside the rolled-back query-runner
  transaction, because the append-only triggers make cleanup impossible.
  The existing `B5: … undoes and redoes cleanly` test stays as it is.
- [x] 6.2 CI `changes` job: `git diff --name-only --no-renames` (D6).
- [x] 6.3 `approval-actions.tsx`: drop the unused `zodResolver` (D5).
- [x] 6.4 Offer rates by version in the loan-offers delta (B5 scenario).
  - Unit tests in `offers/offer-terms.spec.ts`:
    `B5: the offer uses the rates of the case's product version`.
  - Rename the two version tests in `product.spec.ts` (`v1 offer rates are
    unchanged`, `an unknown product version …`) from B3 to B5. B3 is the
    schedule total. The by-grade rates test stays B3.
- [x] 6.5 Docs:
  - README "Checks": three jobs, and `verify` skipped on docs-only PRs;
  - verification.md: say the recommendation and booking tests are unchanged;
    the V3 decline test changed as allowed;
  - ADR-003 status line: the naming fix is not attributed to Nathalia;
  - A-69: now used twice (`AddTestAdminRole` and
    `AddReferralDeclineReasonCode`).

  Keep `@hookform/resolvers`: the sign-in and application forms still use
  it.
