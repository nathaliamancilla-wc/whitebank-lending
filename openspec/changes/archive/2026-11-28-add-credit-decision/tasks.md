# Tasks: add-credit-decision

Prerequisite (human): PostgreSQL running locally. Every e2e `describe` builds
its own app and starts from `resetTestDatabase()`. Simulator modes are reset to
`none` between tests (fresh app, or `PUT /simulators/:name` back to `none`).

## 1. Ports, money helpers and the pure engine

- [x] 1.1 Add to `packages/contracts/src/` the three port interfaces, their response types and injection tokens, and `ProviderUnavailableError` (design D1, D2); export them from `index.ts`; verify `pnpm --filter @whitebank/contracts build` and the API typecheck pass
- [x] 1.2 Add to `apps/api/src/common/money.ts` the grade-C DTI fraction (`dtiFraction`), fraction-versus-percent comparison and `formatPercentOneDecimal` (design D4, `BigInt`, no floats); unit test in `money.spec.ts` named `D9: DTI values match docs/domain.md section 4` (the five worked cases give 16.1%, 27.2%, 46.6%, 67.9%, 33.0% and compare correctly against 25, 35, 40, 45 and 60; exactly-60% is not above 60); verify it passes
- [x] 1.3 Add `apps/api/src/decision/reason-codes.ts` (every code of rule set v1 and scorecard v1, including `CORE_UNAVAILABLE`, `HIGH_DTI`, with plain-language labels), `ruleset-v1.ts`, `scorecard-v1.ts` (constants and the clamp) and version registries; unit test `reason-codes.spec.ts` named `D7: every reason code the engine can produce has a label` (distinct, non-empty, not equal to the code); verify it passes
- [x] 1.4 Implement `decide()` in `apps/api/src/decision/engine.ts` (design D3, pure) and `replay()` in `replay.ts`; unit tests in `engine.spec.ts`, each named with its AC ID, all passing:
  - `D3: seeded applicants score as docs/domain.md section 4 says` (Maria 150k/24 746 A, Joel 612 C, Bea 530 E, Maria 400k/24 726 B)
  - `D3: scores are clamped` (449, 450, 820, 821 → 450, 450, 820, 820)
  - `D3: good score, no trigger, amount within the limit auto-approves` (engine level: outcome, no reason codes)
  - `D4: grey-zone score with a thin file refers` (engine level: `SCORE_GREY_ZONE`, `THIN_FILE`)
  - `D4: no bureau file refers` (a `NONE` file with otherwise strong inputs → refer including `NO_BUREAU_FILE`)
  - `D5: a score below 600 auto-declines with its negative factors` (engine level: `SCORE_BELOW_THRESHOLD`, `HIGH_DTI`, `RECENT_MISSED_PAYMENT` in that order)
  - `D6: a good score above the auto-approval limit refers` (exactly `AMOUNT_ABOVE_AUTO_LIMIT`)
  - `D9: DTI above 40 percent refers` (Maria 300k/12: exactly `DTI_ABOVE_40`, score 701)
  - `D1: an existing default is a knockout, whatever the score would be` (score and grade null)
  - `D2: age outside 21 to 65 is a knockout` (ages 20 and 66 fail; 21 and 65 pass, computed from date parts across a birthday)
  - `X1: a knockout that can still be checked declines despite an outage` (engine level: bureau unavailable + age 67 → decline `AGE_OUT_OF_RANGE`; bureau unavailable + sanctions match → `SANCTIONS_MATCH`)
  - `X1: provider failure alone refers with its codes` (each provider and all three unavailable for Maria 150k/24 → refer with exactly the `*_UNAVAILABLE` codes in order; score null without bureau or core)
  - `X1: an outage referral keeps the triggers that can still be checked` (Maria 400k/24 bureau unavailable → `BUREAU_UNAVAILABLE`, `AMOUNT_ABOVE_AUTO_LIMIT`; Joel 200k/36 KYC/AML unavailable → `AML_UNAVAILABLE`, `SCORE_GREY_ZONE`, `THIN_FILE`, score 612; Bea 50k/12 KYC/AML unavailable → refer `AML_UNAVAILABLE`, `DTI_ABOVE_40`, score 530, not declined)
  - `D8: the engine is pure` (same inputs twice → deep-equal results; `engine.ts`, `ruleset-v1.ts` and `scorecard-v1.ts` contain no `Date`, `Math.random`, `fetch` or import outside `decision/`, `common/money` and type-only imports from `@whitebank/contracts`)
- [x] 1.5 Unit test `apps/api/src/decision/no-simulator-imports.spec.ts` named `ports only: decision and case code never import a simulator` (scans `src/decision` and `src/cases` for imports from `simulators/`; fails on any); verify it passes

## 2. Request IDs and reserved field names (api-errors)

- [x] 2.1 Change `requestIdMiddleware` (always generate; echo a safe caller ID as `x-client-request-id`, kept in `req.clientRequestId`) and append ` client=<id>` to the filter's log line when present (design D8); update `apps/api/test/app.e2e-spec.ts` to the new scenarios `P2: safe caller-supplied request ID is echoed, not reused` and `P2: unsafe caller-supplied request ID is ignored`; also update the unknown-route test (`P3: unknown route returns problem details`, `app.e2e-spec.ts`), whose body `requestId` is now the generated ID, not the caller's; verify they pass and the P2 tests fail with the old middleware
- [x] 2.2 Add `rejectReservedKeys` middleware after `rejectNulInBodies` (design D9) with unit tests in `body-reserved-keys.spec.ts` (own `__proto__`, `constructor`, `prototype` at top level and nested, and inside arrays → 400 fixed detail; `"proto"`, `"constructor_name"` pass; walk is iterative); verify they pass

## 3. Simulators and their controls

- [x] 3.1 Add `apps/api/src/simulators/` (design D1, D2): `simulated-data.ts` (domain §4 per seeded applicant ID), the three simulator classes with fault behavior, `SimulatorFaultsService`, and `simulators.module.ts` binding classes to port tokens; unit tests `simulators.spec.ts`: each simulator answers the seed values for Maria, Joel and Ramon and the unknown-applicant defaults with `simulated: true`; `outage` throws `ProviderUnavailableError`; `timeout` settles only on abort; `malformed` returns the wrong shape; verify they pass
- [x] 3.2 Add `ProviderGateway` in `apps/api/src/decision/provider-gateway.ts` (parallel calls, `AbortController` timeout from `SIMULATOR_TIMEOUT_MS`, strict shape checks); unit test `provider-gateway.spec.ts` named `X1: each fault mode makes the provider unavailable` (with a 200 ms timeout: outage, timeout and malformed each → `unavailable` with that reason; the timeout case settles between 150 and 1000 ms; a shape-valid answer → `answered`); verify it passes
- [x] 3.3 Add `GET /simulators` and `PUT /simulators/:name` (design D7) and register the module in `AppModule`; add `SIMULATOR_TIMEOUT_MS` to `.env.example`; e2e tests in `apps/api/test/simulators.e2e-spec.ts`, all passing:
  - `X1: a user switches the bureau to outage and back` (Marco: reads all `none`, sets `bureau` `outage`, reads `outage`, sets `none`; each change 200; the info log line has the user ID and no personal data)
  - `X1: invalid simulator settings are refused` (unknown name 404, unknown mode 400 with `errors` for `fault`, form body 415, anonymous read 401; modes unchanged)
  - `X1: modes start as none on a fresh API` (set `outage`, start a second app instance → all `none`)

## 4. Decision records

- [x] 4.1 Migration `CreateDecisionRecord` and entity (design D5) with the append-only trigger (`CREATE OR REPLACE FUNCTION`); add to the migration list and `ENTITIES`; verify `db:migrate`, `db:revert`, `db:migrate` and `db:reset` twice succeed on the test database
- [x] 4.2 E2E test in `apps/api/test/credit-decision.e2e-spec.ts` named `D8: a decision record cannot be changed or deleted` (raw `UPDATE decision_record SET outcome = 'AUTO_APPROVED'` and `DELETE` → each fails with "decision_record is append-only"; record unchanged); verify it passes

## 5. Deciding on submit and "Run decision"

- [x] 5.1 Implement `DecisionService.evaluate` in `decision/` and `CaseDecisionService` in `cases/` (design D1, D6; `cases` imports `decision`, never the reverse) and call it from `CasesService.create` for newly created cases (errors logged, response 201 with the `SUBMITTED` case); add `POST /cases/:id/decision`; add `decision` to the case view (design D10); verify typecheck
- [x] 5.2 E2E tests in `apps/api/test/credit-decision.e2e-spec.ts` through `POST /cases`, each named with its AC ID, all passing (simulators reset to `none` before each test; a 200 ms `SIMULATOR_TIMEOUT_MS` for the fault tests except the stuck-provider one):
  - `D1: a sanctions hit auto-declines without a score` (Ramon 50k/12/60k)
  - `D2: age outside 21 to 65 is a knockout` (Lito 80k/24/40k: `AGE_OUT_OF_RANGE`, no score)
  - `D9: DTI above 60 percent is a knockout` (Nico 100k/24/35k)
  - `D3: good score, no trigger, amount within the limit auto-approves` (Maria 150k/24/85k: `APPROVED`, 746 A, no reasons)
  - `D4: grey-zone score with a thin file refers` (Joel 200k/36/45k: `REFERRED`, `SCORE_GREY_ZONE`, `THIN_FILE`, 612 C)
  - `D5: a score below 600 auto-declines with its negative factors` (Bea 50k/12/30k)
  - `D6: a good score above the auto-approval limit refers` (Maria 400k/24)
  - `D9: DTI above 40 percent refers` (Maria 300k/12)
  - `X1: bureau outage or timeout refers, not declines` (bureau `outage`, `timeout`, `malformed` in turn: `REFERRED`, exactly `BUREAU_UNAVAILABLE`, no score, response under 5 s)
  - `X1: AML or core outage refers with its own reason`
  - `X1: a knockout that can still be checked declines despite an outage` (bureau `outage`: Lito → `AGE_OUT_OF_RANGE`; Ramon → `SANCTIONS_MATCH`)
  - `X1: a sanctions check that cannot run refers` (KYC/AML `timeout`: Ramon → `REFERRED`, `AML_UNAVAILABLE`)
  - `X1: a stuck provider cannot hang a request` (default 3 s timeout, core `timeout`: response under 5 s, `CORE_UNAVAILABLE`)
  - `D7: reason codes come with labels` (Joel and Bea: every code has a non-empty label that is not the code)
  - `U3: simulated responses are marked and match the seed` (Joel's record: thin file, 350000 obligations, no default or missed payment; no AML match; 2 years, no inflow; each `simulated: true`)
  - `D8: the decision record holds inputs, versions and outcome` (Joel's record fields as in the scenario, including the as-of date in Asia/Manila)
  - `B6: the decision moves the case and is recorded in its history` (Maria: second entry `DECISION_AUTO_APPROVED`, `SUBMITTED` → `APPROVED`, actor Paolo, same request ID as the first entry)
  - `B6: a decision whose record cannot be stored changes nothing` (case placed in `SUBMITTED` by SQL; `CaseDecisionService.decide` with the decision-record insert made to throw via a Jest spy → rejects; status still `SUBMITTED`, no new history, no record)
  - `D8: replay gives the identical result` (records for the six seeded applicants and a bureau-outage referral, read from the database and replayed → equal field for field)
- [x] 5.3 E2E tests for "Run decision" in the same file, all passing:
  - `A1: an unexpected decision error leaves the case Submitted` (a Jest spy makes `CaseDecisionService.decide` throw once during `POST /cases` for Maria 150k/24: 201 with `SUBMITTED`, one history entry, `decision` null; the captured error log line has the request ID and none of "Maria Santos", "1992-05-14", "8500000", "15000000"; then `POST /cases/:id/decision` → 200 `APPROVED`)
  - `D8: run decision decides a case left in Submitted` (Maria 150k/24 case placed in `SUBMITTED` by SQL with Paolo as creator → 200 `APPROVED`, one record, a `DECISION_AUTO_APPROVED` entry)
  - `B7: running the decision on a decided case is a conflict` (on an `APPROVED` case → 409 "Conflict"; case, history and records unchanged)
  - `R4: only the creating officer can run the decision` (Andrea 404 "Case not found.", Rina 403; still `SUBMITTED`)
  - `B7: concurrent runs of the decision give one decision` (case in `SUBMITTED` by SQL; two simultaneous `POST /cases/:id/decision` → one 200 and one 409; one decision record, one decision history entry)
  - `P4: malformed case ID is refused` on `POST /cases/not-a-uuid/decision` and `%00` → 400 with an `errors` entry for `id`

## 6. Visibility, queues, case view and slice 2 scenarios

- [x] 6.1 Widen `canViewCase` for loan operations (design D10) and update `case-visibility.spec.ts` (`R4: operations see cases from Approved onward`: each status reachable from `APPROVED` → true; `SUBMITTED`, `REFERRED`, `AUTO_DECLINED`, `PENDING_APPROVAL`, `DECLINED` → false); e2e test in `cases-read.e2e-spec.ts` named `R4: operations see an approved case but not a referred or declined one`; change the existing `R4: approver and operations cannot see a Submitted case` test to place its case in `SUBMITTED` by SQL (as the case-lifecycle tests do), keeping both Rina and Marco and the 404 assertion; verify all pass
- [x] 6.2 Fill the referrals queue (design D10, typed `QueueResponse`); e2e test in `apps/api/test/queues.e2e-spec.ts` named `D4: a referred case appears in its officer's referrals queue`; verify it passes and the approvals and bookings queues still return `{ items: [], count: 0 }`
- [x] 6.3 Update the slice 2 tests to the modified scenarios: `A1: valid application saves as Submitted` and `A1: the product limits are inclusive` (first history entry `SUBMITTED`, status is the outcome), `A1: repeated submission returns the same case` (one case, one decision record, two history entries per key; a replay adds nothing), `B6: creating a case writes the first history entry` (request ID is the response's `x-request-id`, never `trace-create-0001`), `A3: data and status are unchanged after a refresh` (`APPROVED`, two entries, decision), and the other places that assume the old behavior: `casesWithKey` counts in `cases-create.e2e-spec.ts` (`history: 1` → 2 in `A1: repeated submission returns the same case`, `A1: an uppercase applicant ID repeats as the same request`, `A2: a key from a rejected submission stays unused`), the list item `status: 'SUBMITTED'` in `A3: officer sees only their own cases, newest first` (Maria 200k/24 is approved), and any other assertion of `SUBMITTED` right after `POST /cases`; verify the slice 2 suites pass and no test is skipped or deleted
- [x] 6.4 E2E test in `cases-create.e2e-spec.ts` named `P4: reserved field name in a body is refused` (the three bodies of the scenario → 400 with the fixed detail, no `errors`, nothing saved); verify it passes
- [x] 6.5 Update `apps/api/test/access-control.e2e-spec.ts`: the route inventory adds `GET /simulators`, `PUT /simulators/:name`, `POST /cases/:id/decision` (14 routes), and the no-session test calls them (each 401); verify both pass

## 7. Console

- [x] 7.1 Case page: "Decision" section and "Run decision" button for a `SUBMITTED` case shown to its officer (design D11); tests in `cases/[id]/case-detail.test.tsx`: `D7: console shows the decision with labels` (outcome, score and grade, each reason label, "Simulated provider data" label) and the updated `A3: console case page shows the same after a reload` (status, decision and history entries shown identically on both loads); a test that "Run decision" posts to `/api/cases/<id>/decision` and refreshes; update the form test `A1: successful submission opens the new case` to mock a decided case (`status: 'APPROVED'`); verify they pass
- [x] 7.2 Referrals queue rows (design D11); test in `queues/queue-view.test.tsx` named `D4: console referrals queue shows the case with its reasons` (reference links to the case, applicant, `₱200,000.00`, both reason labels); the existing empty-queue test still passes; verify both
- [x] 7.3 `/simulators` page and "Simulator controls" header link for every role (design D11); tests: `U3: console simulator controls are labelled simulated` (label text, three simulators with current mode, changing a select sends `PUT /api/simulators/<name>` with `{ fault }` as JSON and shows the new mode) and the header shows the link for all three roles; verify they pass

## 8. Docs and integration

- [x] 8.1 Update AGENTS.md "Where to edit" (decision engine, reason codes and records in `apps/api/src/decision/`; simulators and controls in `apps/api/src/simulators/`), README (simulator controls, `SIMULATOR_TIMEOUT_MS`), and docs/domain.md (§5.4 and §10 gain `CORE_UNAVAILABLE` (A-25); §5.5 step 2 covers any unavailable provider (A-33); §5.5 names the score-decline factors `HIGH_DTI`, `RECENT_MISSED_PAYMENT`, `NO_BUREAU_FILE` (A-32) and says an outage referral keeps the triggers that can still be checked); verify the paths exist and the domain text matches the engine
- [x] 8.2 Run `pnpm build && pnpm typecheck && pnpm lint && pnpm test`; verify all green and record the test counts
  - Note (2026-11-28): all green. 247 tests: API 75 unit and 125 e2e, console 47 (slice 2 ended at 175)
- [x] 8.3 Manual walk in Chrome against `db:reset` data, recorded in `verification.md`: Maria 150k/24 → Approved with 746 A; Joel 200k/36 → Referred with both labels and in the referrals queue; Ramon → Auto-declined, sanctions, no score; bureau set to outage in "Simulator controls" → Maria referred "bureau unavailable", then back to none; Marco sees the approved case and not the referred one. Verify each observed result is written down

## 9. Review amendments

From the combined review round (2026-11-28): nothing blocking; Nathalia chose to fix these four non-blocking items before the PR. No spec change: each brings the code or a test closer to an existing requirement or rule.

- [x] 9.1 `ProviderGateway.call` races the provider's promise against the abort, so a port that ignores its signal cannot hang a submit (ADR-005 R6, scenario "X1 a stuck provider cannot hang a request"); unit test in `provider-gateway.spec.ts` named `X1: a provider that ignores the abort still times out` (a port returning a promise that never settles → `unavailable`, reason `timeout`, within the 200 ms timeout plus margin); verify it fails before the change and passes after
- [x] 9.2 E2E test in `credit-decision.e2e-spec.ts` named `B6: a decision whose history entry cannot be written leaves no decision record` (the history insert made to throw via a Jest spy, after the decision record insert → rejects; status still `SUBMITTED`, no decision record, no history); verify it fails with the transaction removed from `CaseDecisionService.decide`
  - Note (2026-11-28): removing the transaction entirely fails for another reason (the row lock requires one), so the check used was writing the decision record outside the transaction: the test then fails (a record survives the rolled-back status change) and passes with the record inside it
- [x] 9.3 `A1: repeated submission returns the same case` also asserts the repeat's status equals the first response's (the scenario says "same case ID, reference and status"); verify it passes
- [x] 9.4 The decision-failure log line in `CasesService.create` carries the request ID, case ID, error name and the stack without its message line, and a `ConflictException` (a concurrent "Run decision" won) is logged at warn level (non-negotiable 13); extend `A1: an unexpected decision error leaves the case Submitted` to assert the error's message text is not in the log; verify it passes

## Workflow follow-up

- `/spec-review`, manual test and `/lending-code-review` as fresh subagents, one combined round; only a security or data bug blocks. Nathalia confirmed on 2026-11-28 that her slice 2 rule applies to slice 3 too; AGENTS.md is unchanged.
- Archive with `/openspec-archive-change`, sync specs, open the PR.
