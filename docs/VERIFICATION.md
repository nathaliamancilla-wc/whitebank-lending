# Verification: challenge requirements traceability

Audit run on 29 Nov 2026 (Manila time) at commit `9ab16c4` (branch `add-deployment`).
Every row below was checked during this audit by running the code. Nothing here
is taken from earlier summaries, change folders or PR bodies.

How the live evidence was produced:

- **Tests:** `pnpm exec turbo test --force` (cache bypassed), with real
  Postgres 16 for the e2e suites.
- **Live API:** the built API (`pnpm --filter @whitebank/api build`, then
  `node apps/api/dist/main.js`) on port 4100, against a fresh database
  `whitebank_lending_audit`. That database was created with `createdb`, then
  `db:migrate` ("Applied 8 migration(s)") and `db:seed` (7 staff users, 6
  applicants). The live run did not touch the dev servers (:3000, :4000) or the dev database.
- **Calls:** `curl` with one cookie jar per seeded user, and `psql` for row
  counts. Outputs below are copied from the run, cut down to the lines that
  decide each check. IDs: F1 = `PL-000001`, F2 = `PL-000003`.
- **Not done in this audit:** a browser walk of the console. The UI parts are
  covered by the console test suite (179 tests). The live checks call the same
  API routes the console calls.

## 1. Traceability table

| # | Requirement | Where implemented | Test that proves it | How verified now (command → actual output) | Status |
|---|---|---|---|---|---|
| 1 | Seeded sign-in for loan officer, approver, loan operations | `apps/api/src/auth/auth.controller.ts` `POST /auth/sign-in`, `GET /auth/me`; seed `apps/api/src/database/seed/` | `auth.e2e-spec.ts` R1 *every seeded user can sign in with their role*, R1 *each role lands on its own queue* | `POST /auth/sign-in` for all 7 users → `HTTP 200` each; `/auth/me`: paolo.tan `LOAN_OFFICER` → `referrals`, rina.aquino `APPROVER` → `approvals`, marco.bautista `LOAN_OPERATIONS` → `bookings`, test.admin → `null`. Wrong password → `401 "Username or password is incorrect."`; `GET /cases` with no cookie → `401` | DONE |
| 2 | Backend role enforcement (wrong role → 403) | `@Roles(...)` on every route (`*.controller.ts`); global `RolesGuard` in `apps/api/src/common/auth/` (deny by default) | `referral-approval.e2e-spec.ts` R2 *a loan officer or loan operations cannot approve*; `loan-booking.e2e-spec.ts` R3 *an approver or loan officer cannot use the booking API*; `access-control.e2e-spec.ts` R6 *route without declared roles refuses everyone*; R4 suite | 56 wrong-role calls (§3.6) all → `403 "Not allowed"` with a request ID. For example, officer `POST /cases/:id/referral/approval` → `403 "Your role does not allow this action."`, and approver `POST /cases/:id/booking` and `/booking/approval` → `403`. Case `PL-000005` was still `APPROVED` with 2 history rows after all the refused writes | DONE |
| 3 | Maker-checker on override and booking | Booking: `apps/api/src/booking/booking.service.ts` compares the stored `prepared_by` with the session user, and a DB constraint backs it. Override: the recommendation is the officer's (`LOAN_OFFICER`) and approval is `APPROVER`-only, plus `referrals.service.ts` checks the recommender's user ID and a DB check | `loan-booking.e2e-spec.ts` R5 *the maker's own approval is refused*, R5 *roles swapped, the rule still holds*; `append-only.e2e-spec.ts` R5 *the database refuses a checker who is the maker…*, R5 *the database refuses a decision by the recommender*; `referral-approval.e2e-spec.ts` R5 *a recommender who is also an approver is refused* | Marco prepares F1, then Marco approves → `403 "You prepared this booking, so another loan operations user must check it."`, status still `PENDING_BOOKING_CHECK`. Roles swapped on F2: Ella prepares, then Ella approves → same `403`; Marco approves → `200 DISBURSED`. Officer Paolo calls the approval → `403` | DONE |
| 4 | Application validation in the backend | `apps/api/src/cases/dto/create-case.dto.ts`, `apps/api/src/cases/product.ts` (PL v1 limits) | `cases-create.e2e-spec.ts` A2 *amount outside the limits is rejected*, A2 *tenor outside the limits is rejected*, A2 *missing field is rejected*, A2 *money that is not whole pesos…* | Direct `POST /cases` (no UI): ₱19,999, ₱500,001 and ₱150,000.50 → `400 amountCentavos "Amount must be between ₱20,000 and ₱500,000, in whole pesos."`; tenor 5 and 37 → `400 tenorMonths "Tenor must be between 6 and 36 months…"`; missing tenor and income → `400` with 2 field errors. `loan_case rows before=0 after=0` | DONE |
| 5 | Persistence after refresh | Postgres via TypeORM; the console reads the API on every page load | `cases-read.e2e-spec.ts` A3 *data and status are unchanged after a refresh*; `loan-booking`/`referral-approval` A3 *…reads the same after a restart*; console A3 *console case page shows the same after a reload* | Saved `GET /cases/:id` for 8 cases (`jq -S`), stopped the API (pid 47961), started a new process (pid 49312), read them again and ran `diff`: all 8 `identical` (PL-000001 to PL-000008, including DISBURSED, REFERRED and APPROVED cases) | DONE |
| 6 | Knockouts run before the score; auto-approve / refer / decline bands | `apps/api/src/decision/engine.ts` `decide()`, `ruleset-v1.ts`, `scorecard-v1.ts` | `engine.spec.ts` + `credit-decision.e2e-spec.ts` D1–D6, D9 (e.g. D1 *a sanctions hit auto-declines without a score*, D9 *DTI above 60 percent is a knockout*) | Ramon → `AUTO_DECLINED score null [SANCTIONS_MATCH]`; Lito (67) → `AUTO_DECLINED score null [AGE_OUT_OF_RANGE]`; Nico → `AUTO_DECLINED score null [DTI_ABOVE_CAP]`; Bea → `AUTO_DECLINED 530 E`; Maria ₱150k → `AUTO_APPROVED 746 A`; Joel → `REFERRED 612 C`; Maria ₱400k → `REFERRED 726 B [AMOUNT_ABOVE_AUTO_LIMIT]`. A knocked-out case has a null score | DONE |
| 7 | Reason codes on every decline and referral | `apps/api/src/decision/reason-codes.ts` (code → label) | `reason-codes.spec.ts` D7 *every reason code the engine can produce has a label*; D5 *…auto-declines with its negative factors* | Every decline and referral in the run had at least one code with a label, e.g. Bea `SCORE_BELOW_THRESHOLD: Credit score is below 600`, `HIGH_DTI`, `RECENT_MISSED_PAYMENT`; Joel `[SCORE_GREY_ZONE, THIN_FILE]`; outage `[BUREAU_UNAVAILABLE]` | DONE |
| 8 | Decision record stores inputs, rule and scorecard versions and the outcome; re-running gives the same outcome | `apps/api/src/decision/decision-record.entity.ts` (append-only table `decision_record`); `apps/api/src/decision/replay.ts` `replay()` | `credit-decision.e2e-spec.ts` D8 *the decision record holds inputs, versions and outcome*, D8 *replay gives the identical result*; `engine.spec.ts` D8 *the engine is pure*; `append-only.e2e-spec.ts` D8 *a decision record cannot be changed or deleted* | `psql` on PL-000001: `ruleset-v1 / scorecard-v1 / AUTO_APPROVED / 746` with an inputs snapshot (application, bureau, kycAml, core replies). Replay script `node replay-audit.js` (loads every stored record and calls the built `replay()`): **`12/12 decision records replay identically (outcome, score, grade, DTI, rule results, reason codes)`** | DONE |
| 9 | Referral review data, recommendation, override reason required | `apps/api/src/cases/case-referral.view.ts`; `apps/api/src/referrals/referrals.service.ts` + `recommendation-shape.ts`; console `apps/backoffice/src/app/cases/[id]/referral-section.tsx` | V1 *the officer sees everything needed to review Joel*; V2 *an override without a reason is refused*; console V1 *console shows the referral trigger and the recommendation form* | `GET /cases/PL-000003` returns the applicant; score 612 C; DTI 27.2%; rules `AGE/SANCTIONS/EXISTING_DEFAULT/DTI_CAP = pass`; reasons; provider data (bureau, kycAml, core); and the automated recommendation. A counter-offer without a reason → `400 overrideReasonCode "Choose a reason for this override.", rationale "Explain this override."`, status still `REFERRED`. With the code and rationale → `200 PENDING_APPROVAL` | DONE |
| 10 | Authority limit: an approval above the limit is blocked | `apps/api/src/referrals/approval-rule.ts` (amount ≤ authority, grade A–C); queue flag `approvable` | `approval-rule.spec.ts`; V4 *Jose cannot approve Maria…*, V4 *both approvers see the case, flagged for Jose only*, V3 *an amount equal to the authority is within it* | Maria ₱400k: Jose's queue shows `"approvable":false,"notApprovableReason":"ABOVE_AUTHORITY"`; Jose approves → `403 "This amount is above your approval authority. An approver with enough authority must approve it."`, status still `PENDING_APPROVAL`; Rina approves → `200 APPROVED`. Jose approves Joel's ₱120k counter-offer → `200` (within ₱200k) | DONE |
| 11 | Booking creates a loan account, repayment schedule and disbursement in the simulated core | `apps/api/src/booking/booking.service.ts`; `simulators/core`, `simulators/disbursement` | `loan-booking.e2e-spec.ts` B2 *maker prepares, checker approves: one account, one schedule, one disbursement*; B2 *Joel's counter-offer from application to disbursement (flow F2)* | F1: `200 DISBURSED account SIM-PL-1CE1E0EC69, principal 15000000, interest 4320000, total 19320000, rows 24, disbursement SIM-DSB-188CFD2279, amount 15000000`. `psql`: `accounts 1, disbursements 1, schedule_rows 24` | DONE |
| 12 | Money stored exactly; schedule total = principal + interest; rounding rule documented | `apps/api/src/common/money.ts` (`addOnInterestCentavos`, `addOnScheduleAmounts`, `splitLastAbsorbs`); rule in `docs/adr/001-money-and-interest.md` R1–R5 (half-up once per loan; the last row absorbs the remainders) | `money.spec.ts` B3 *the schedule total equals principal plus interest to the centavo*, B3 *interest is rounded half-up once*; `loan-booking.e2e-spec.ts` B3 (₱100,001 / 7 months case) | All 15 money columns are `bigint` (`information_schema`). F1 schedule: `sumPrincipal 15000000, sumInterest 4320000, sumTotal 19320000 = principal+interest 19320000`. F2: `sumTotal 18912000 = 12000000 + 6912000`, last row `principal 333345` absorbs the remainder | DONE |
| 13 | Duplicate booking and disbursement protection | `apps/api/src/booking/keys.ts` (idempotency keys) + unique constraints `loan_account_case_id_key`, `loan_account_idempotency_key_key`, `disbursement_case_id_key`, `disbursement_idempotency_key_key` | B4 *a repeated approval returns the same account*, B4 *a double-clicked approval books once*, B4 *the database refuses a second account or disbursement* | Second approval on F1 → `200` with the same `SIM-PL-1CE1E0EC69`; prepare again → `409 "Only a signed case can be prepared for booking."`. Two **parallel** approvals on PL-000002 → both `200`, same account `SIM-PL-E61FFC7F8C` and same disbursement `SIM-DSB-8FC55F696A`. `psql`: `accounts 1, disbursements 1` | DONE |
| 14 | Case status, decision record, loan account, schedule and disbursement agree | `apps/api/src/cases/case.view.ts`, `case-booking.view.ts` | B5 *status, decision, offer, account, schedule and disbursement agree* | F1: `offerAmount 15000000 = accountPrincipal 15000000 = disbursed 15000000; offerInterest 4320000 = accountInterest 4320000; offerRate 120 = accountRate 120; decision AUTO_APPROVED; status DISBURSED` | DONE |
| 15 | Activity history shows who, what and when for every state change | `apps/api/src/cases/case-history-entry.entity.ts` (append-only, DB trigger), `case-transition.service.ts` (same transaction) | B6 *the history cannot be truncated*, B6 *a change whose history entry fails is rolled back*, B6 *the history reads in plain language* | F2 history: 8 entries, each with a time, the actor, the actor's role, the action and from → to status, from `APPLICATION_SUBMITTED null→SUBMITTED` (Paolo) to `REFERRAL_APPROVED` (Jose), `BOOKING_PREPARED` (Ella), `LOAN_BOOKED` and `LOAN_DISBURSED` (Marco) | DONE |
| 16 | Failure case: bureau outage → manual review (not decline); failed booking retried safely | `apps/api/src/decision/provider-gateway.ts` + `engine.ts` §5.5 step 2; `booking.service.ts` retry with the same key | X1 *bureau outage or timeout refers, not declines*; X2 *a retry after a core timeout creates exactly one account*; X2 *a disbursement timeout and retry disburse exactly once* | test.admin sets the bureau to `outage`: new Maria case → `REFERRED score null [BUREAU_UNAVAILABLE]`; bureau `timeout` → the same. Core `timeout` during booking approval → `200 BOOKING_FAILED`, shown in the bookings exception queue; core back to `none`, retry → `200 DISBURSED`; a second retry → `200` with the same records. `psql`: `accounts 1, disbursements 1, attempts 3`. See gap 1 for what happens to the outage referral after this | DONE (gap 1 closed: an outage referral can now be decided again, X3) |
| 17 | Each simulated service behind its own interface with a failure toggle | Ports `CreditBureauPort`, `KycAmlPort`, `CoreBankingPort` (`packages/contracts/src/providers.ts`), `DisbursementPort`, `ESignaturePort` (`packages/contracts/src/booking.ts`); faults in `apps/api/src/simulators/simulator-faults.service.ts` | `no-simulator-imports.spec.ts`; X1 *each fault mode makes the provider unavailable*; `simulators.e2e-spec.ts` | `GET /simulators` (test.admin) → `bureau, kyc-aml, core, e-signature, disbursement`, each with a fault of `none/outage/timeout/malformed`. `grep` of `decision/ booking/ offers/ cases/ referrals/` for `simulators/` imports (spec files excluded) found none | DONE |
| 18 | Automated tests for decision rules, authority limits, role boundaries and duplicate booking | as above | Decision: D1–D9 (unit + e2e). Authority: V3/V4 + `approval-rule.spec.ts`. Roles: R2–R6. Duplicates: B4 (6 tests) | `pnpm exec turbo test --force` → 541 passed, 0 failed, 0 skipped (§2) | DONE |

## 2. Full test run

Command: `pnpm exec turbo test --force`. Exit code 0.

```
@whitebank/api:test: Test Suites: 26 passed, 26 total        (API unit)
@whitebank/api:test: Tests:       114 passed, 114 total
@whitebank/api:test: Test Suites: 16 passed, 16 total        (API e2e, real Postgres)
@whitebank/api:test: Tests:       248 passed, 248 total
@whitebank/api:test: Time:        93.389 s
@whitebank/backoffice:test:  Test Files  33 passed (33)      (console)
@whitebank/backoffice:test:       Tests  179 passed (179)
 Tasks:    3 successful, 3 total
  Time:    1m41.629s
```

E2E suites: auth, queues, access-control, referral-approval, loan-booking,
simulators, credit-decision, loan-offers, seed, cases-read, cases-create,
applicants, migrations, case-lifecycle, append-only, app. A search for
`it.skip/.only/.todo`, `xit` and `xdescribe` found none. The only warning in
the run is Node's `localStorage` ExperimentalWarning in the console tests.

No test is missing for any of the 18 requirements.

## 3. Flow walk-throughs (live API)

### F1: Maria Santos, ₱150,000 / 24 months, auto-approve → book

| Step | Call (as) | Result |
|---|---|---|
| Apply | `POST /cases` (paolo.tan) | `201 APPROVED`, decision `AUTO_APPROVED 746 A`, `ruleset-v1/scorecard-v1` ✔ |
| Offer | `GET /cases/:id` | offer `15000000` centavos at `120` bp, interest `4320000` ✔ |
| Accept and e-sign (simulated borrower) | `POST /offer/acceptance` (paolo.tan) | `200 SIGNED` ✔ |
| Prepare booking (maker) | `POST /booking` with checklist (marco.bautista) | `200 PENDING_BOOKING_CHECK` ✔ |
| Maker approves own booking | `POST /booking/approval` (marco.bautista) | `403`, unchanged ✔ |
| Checker approves | `POST /booking/approval` (ella.reyes) | `200 DISBURSED`, account `SIM-PL-1CE1E0EC69`, 24 rows, disbursement ₱150,000 ✔ |
| Duplicate | same approval again | `200`, same account; DB shows 1 account and 1 disbursement ✔ |

History: `APPLICATION_SUBMITTED → DECISION_AUTO_APPROVED → OFFER_ACCEPTED_AND_SIGNED → BOOKING_PREPARED (Marco) → LOAN_BOOKED (Ella) → LOAN_DISBURSED (Ella)`.
**F1 works end to end. No break found.**

### F2: Joel Reyes, ₱200,000 / 36 months, referred → counter-offer → approve → book

| Step | Call (as) | Result |
|---|---|---|
| Apply | `POST /cases` (paolo.tan) | `201 REFERRED 612 C [SCORE_GREY_ZONE, THIN_FILE]` ✔ |
| Review data | `GET /cases/:id` | applicant, rules, DTI 27.2%, provider data, automated recommendation ✔ |
| Counter-offer without a reason | `POST /referral/recommendation` | `400`, 2 field errors, still `REFERRED` ✔ |
| Counter-offer ₱120,000 / 36 with `THIN_FILE_REDUCE_EXPOSURE` and a rationale | same | `200 PENDING_APPROVAL` ✔ |
| Officer tries to approve | `POST /referral/approval` (paolo.tan) | `403` ✔ |
| Jose approves (₱120k ≤ ₱200k authority, grade C) | `POST /referral/approval` (jose.santos) | `200 APPROVED`, offer ₱120,000 / 36 at 160 bp, interest ₱69,120 ✔ |
| Approver tries to book | `POST /booking`, `/booking/approval` (jose.santos) | `403` both, still `SIGNED` ✔ |
| Accept and e-sign | `POST /offer/acceptance` (paolo.tan) | `200 SIGNED` ✔ |
| Prepare (Ella), Ella approves her own | | `200`, then `403` ✔ |
| Marco checks | `POST /booking/approval` (marco.bautista) | `200 DISBURSED`, principal 12,000,000 + interest 6,912,000 = 18,912,000; 36 rows ✔ |

**F2 works end to end. No break found.** (F2 here used Jose to also show an
approval within authority. Rina can approve the same case.)

### 3.6 Wrong-role matrix (all `403 "Not allowed"`, each with a request ID)

- Approver, operations and test.admin → `POST /cases`, `GET /applicants`, `POST /cases/:id/decision`, `/offer/acceptance`, `/offer/decline`, `/referral/recommendation`, `GET /queues/referrals`
- Officer, operations and test.admin → `/referral/approval`, `/referral/decline`, `GET /queues/approvals`
- Officer, approver and test.admin → `/booking`, `/booking/approval`, `/booking/rejection`, `/booking/retry`, `/disbursement/retry`, `GET /queues/bookings`
- Officer, approver and operations → `GET /simulators`, `PUT /simulators/bureau`
- Approver and operations → `GET /cases`

56 calls in total, 56 × 403, 0 other answers.

## 4. Gaps found, and what happened to them

The 18 requirements have no MISSING or PARTIAL status. The audit found three
gaps. Gaps 1 and 2 were closed the same night by the change `close-audit-gaps`
(AC X3, A-79, ADR-004 R3 amendment). Proposal-verifier run 1 rejected the
plan, run 2 approved it. Live evidence is in
`openspec/changes/close-audit-gaps/verification.md`.

1. **An outage referral could only end in a decline (X3). Closed.**
   - Before: on `PL-000006` (bureau outage, no score), a recommendation other
     than decline got `409 "This case has no approvable grade (A–C)…"`, and
     `POST /cases/:id/decision` got `409 "This case has already been decided."`
   - Now: once the bureau is back, `POST /cases/PL-000006/decision/rerun` by
     Paolo answers `200 APPROVED`, `AUTO_APPROVED 746 A`, offer 15000000
     centavos at 120 bp. Both decision records are kept (`REFERRED|-|BUREAU_UNAVAILABLE`,
     then `AUTO_APPROVED|746|`), and the history records
     `DECISION_RERUN_AUTO_APPROVED REFERRED->APPROVED by Paolo Tan`.
   - Refusals: Rina (approver) gets 403, and a second rerun gets 409.
   - Tests: 12 e2e tests in `apps/api/test/decide-again.e2e-spec.ts` (X3, B7,
     R4, B6, D8), 2 e2e tests and 1 unit test on the gated transitions, and 4
     console tests.
2. **Replay could not be seen outside tests (D8). Closed.**
   - `GET /cases/:id` now carries `decision.replay.identical`, computed from
     the stored record, plus `earlierDecisions`.
   - All 12 audit cases returned `replay.identical=true`.
   - The decision card shows "Replay check: identical…", or a red warning
     when the replay differs.
   - Tests: `D8: the case shows an identical replay`, `D8: a decided-again
     case lists its earlier decision`, 3 unit tests of the comparison, and 3
     console tests.
3. **No browser walk in the first audit. Partly closed.**
   - A Chrome walk on a console built from this branch showed:
     - outage referral → "Decide again" → confirm → Approved, with the
       replay check, earlier decisions and the new history entry;
     - the F2 case page end to end (referral, counter-offer, approval,
       offer, booking, 36-row schedule, history).
   - F1 and F2 were not clicked through every role in the browser. They are
     covered by §3 (live API) and the console tests.
