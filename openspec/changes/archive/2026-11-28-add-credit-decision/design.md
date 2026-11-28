# Design: add-credit-decision

## Context

See proposal.md for why. Slice 2 left: the `cases` module with
`CaseTransitionService` (row lock, 409, history in the caller's transaction),
`POST /cases` creating a `SUBMITTED` case idempotently, `canViewCase()`, an
append-only `case_history` (trigger with `CREATE OR REPLACE FUNCTION`, because
TypeORM's `dropDatabase` keeps functions), and body middleware for depth and
NUL checks (add-staff-auth D11, D12). `packages/contracts` holds only
`ProviderMode` and `SimulatedFault`. The domain rules are docs/domain.md §5
(inputs, knockouts, scorecard, triggers, precedence) and §10 (failures).

Worked numbers this design must reproduce (domain §4, checked by hand):
Maria ₱150,000/24 → DTI 13,650/85,000 = 16.06%, 746 A, approve; Joel
₱200,000/36 → 27.2%, 612 C, refer (grey zone, thin file); Bea ₱50,000/12 →
46.6%, 530 E, decline; Nico ₱100,000/24 → 67.9%, knockout; Maria ₱400,000/24 →
33.0%, 726 B, refer (amount); Maria ₱300,000/12 → 40.9%, 701 B, refer (DTI).

## Goals / Non-Goals

**Goals:** a pure, replayable engine; providers behind ports with bounded,
typed failures; one transaction for decision record, status change and
history; no float anywhere in DTI.

**Non-Goals:** rule configuration in the database (ADR-004 alternatives);
re-deciding decided cases; persisting simulator modes; a decision history UI
beyond the latest decision.

## Decisions

### D1. Modules and files

- `packages/contracts/src/`: `credit-bureau.port.ts`, `kyc-aml.port.ts`,
  `core-banking.port.ts` (interfaces, response types, injection tokens as
  string constants), `provider-unavailable.error.ts`
  (`ProviderUnavailableError` with `provider` and `reason`: `outage`,
  `timeout`, `malformed`).
- `apps/api/src/simulators/`: `bureau/`, `kyc-aml/`, `core/` (one simulator
  class each, implementing its port, answering from `simulated-data.ts` keyed
  by the seeded applicant IDs), `simulator-faults.service.ts` (in-memory modes),
  `simulators.controller.ts` (controls API), `simulators.module.ts` (the only
  place that binds simulator classes to port tokens; ADR-005 R2, R3).
- `apps/api/src/decision/`: `ruleset-v1.ts` and `scorecard-v1.ts` (versioned
  constants), `engine.ts` (`decide()`, pure), `reason-codes.ts` (codes and
  labels), `replay.ts`, `decision-record.entity.ts`, `provider-gateway.ts`
  (calls the ports with timeout and shape checks), `decision.service.ts`
  (gathers inputs and runs `decide()`; writes nothing), `decision.module.ts`.
- `apps/api/src/cases/case-decision.service.ts` (`CaseDecisionService`):
  applies a decision to a case (lock, decision record, transition, history in
  one transaction). It lives in `cases` so the dependency runs one way:
  `cases` imports `decision`, never the reverse, and no `forwardRef` is needed.
- `apps/api/src/common/money.ts` gains the grade-C installment and DTI fraction
  helpers and a one-decimal percent formatter (ADR-001 R5: money arithmetic and
  rounding stay in this one module).

Decision code imports only the port interfaces and tokens from
`@whitebank/contracts`, never a simulator (non-negotiable 14); a unit test
scans `apps/api/src/decision` and `apps/api/src/cases` for imports of
`simulators/` and fails on any.

### D2. Ports and the provider gateway

Each port has one method taking the applicant ID and an `AbortSignal`:
`CreditBureauPort.getReport` → `{ simulated: true, fileDepth: 'FULL' | 'THIN' |
'NONE', monthlyObligationsCentavos, existingDefault, recentMissedPayment }`;
`KycAmlPort.screen` → `{ simulated: true, sanctionsMatch }`;
`CoreBankingPort.getRelationship` → `{ simulated: true, yearsAsCustomer,
stableSalaryInflow }`.

`ProviderGateway` calls all three in parallel (`Promise.allSettled`). Each call
gets an `AbortController` aborted after `SIMULATOR_TIMEOUT_MS` (default 3000,
read from config; tests override it). Outcomes: a reply that passes a strict
shape check (exact keys and types, safe-integer centavos, non-negative
integers) → `{ status: 'answered', response }`; a thrown
`ProviderUnavailableError`, an abort, or a reply failing the shape check →
`{ status: 'unavailable', reason }`. Parallel calls bound the whole gathering
to one timeout, so a submit with every provider stuck still answers in about
3 seconds (spec: within 5). ADR-005 R6 has adapters turn faults into
`ProviderUnavailableError`; simulators do throw it for `outage`, while the
gateway maps an abort or a reply failing the shape check straight to
`unavailable` with the same reasons, because there is no provider error object
to translate in those two cases. The decision sees one typed result either
way.

Simulator fault behavior: `outage` throws `ProviderUnavailableError('outage')`
at once; `timeout` returns a promise that settles only when the signal aborts
(no timer left running, so tests don't leak handles); `malformed` resolves
`{ simulated: true, unexpected: 'shape' }`. An unknown applicant gets
`fileDepth: 'NONE'`, no match, and `yearsAsCustomer: 0, stableSalaryInflow:
false`.

### D3. The engine

`decide(inputs, versions) → DecisionResult` is pure (ADR-004 R1): no clock,
randomness, I/O or provider calls. `inputs` = `{ application: { amountCentavos,
tenorMonths, declaredMonthlyIncomeCentavos, birthDate, asOfDate }, bureau,
kycAml, core }`, each provider being `answered` or `unavailable`. `versions` =
`{ ruleset: 'ruleset-v1', scorecard: 'scorecard-v1' }`, looked up in registries
so old versions can be kept for replay (ADR-004 R2).

Order (domain §5.5):
1. Knockouts in domain order, each `pass`, `fail` or `not_evaluated` (its
   data is unavailable): `AGE` (application only), `SANCTIONS` (needs AML),
   `EXISTING_DEFAULT` (needs bureau), `DTI_CAP` (needs bureau). Any `fail` →
   `AUTO_DECLINED` with the failing codes; score, grade empty.
2. Any provider unavailable (bureau, KYC/AML or core; A-33 reads domain §5.5
   step 2 this way) → `REFERRED` with the `*_UNAVAILABLE` codes in the
   order bureau, AML, core, followed by every step-4 trigger that can still be
   evaluated, in §5.4 order (domain §5.5 step 2 and "refer with every
   trigger's code"): `AMOUNT_ABOVE_AUTO_LIMIT` always; `THIN_FILE`,
   `NO_BUREAU_FILE` and `DTI_ABOVE_40` when the bureau answered;
   `SCORE_GREY_ZONE` when a score exists. Score and grade are computed only if
   bureau and core both answered. A score below 600 does not decline here: the
   provider failure refers first (non-negotiable 9), so Bea with KYC/AML down
   is referred with `AML_UNAVAILABLE`, `DTI_ABOVE_40`.
3. Score (scorecard v1, clamp 450–820, grade). Score < 600 →
   `AUTO_DECLINED` with `SCORE_BELOW_THRESHOLD` then present negatives in the
   order `HIGH_DTI`, `RECENT_MISSED_PAYMENT`, `NO_BUREAU_FILE` (A-32).
4. Triggers in domain §5.4 order: `SCORE_GREY_ZONE` (600–699), `THIN_FILE`,
   `NO_BUREAU_FILE`, `DTI_ABOVE_40`, `AMOUNT_ABOVE_AUTO_LIMIT` (> 30,000,000
   centavos). Any → `REFERRED` with all of them.
5. Otherwise `AUTO_APPROVED`.

Result: `{ outcome, score, grade, dti: { numerator, denominator } | null,
ruleResults: [{ rule, result }], reasonCodes }`. Every code has a label in
`reason-codes.ts`; a unit test checks all codes the engine can emit have
distinct, non-empty labels (D7).

Age: whole years between `birthDate` and `asOfDate` from their date parts
(as the slice 2 test helper does). `asOfDate` is the case's `created_at` as a
calendar date in Asia/Manila (A-31), computed by `CaseDecisionService` with
`Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' })` and stored in the
inputs snapshot, so replay never reads a clock.

### D4. DTI without floats

In `money.ts`, with `BigInt`: installment at grade C = (P + P·160·T/10000) / T,
so DTI = (O·10000·T + P·(10000 + 160·T)) / (I·10000·T), where O is
obligations, P principal, I income (centavos) and T tenor. The engine keeps
numerator and denominator; "DTI > 60%" is `numerator·100 > 60·denominator`,
and likewise for 25, 35, 40 and 45. `formatPercentOneDecimal(num, den)` rounds
half-up once, for display only. With no bureau answer, DTI is not computed.
For a `NONE` bureau file, obligations are 0. Values stay far inside `bigint`
range (numerator ≤ about 4·10^14 for the product limits).

### D5. Decision records

Migration `CreateDecisionRecord`: enum `decision_outcome` (`AUTO_APPROVED`,
`REFERRED`, `AUTO_DECLINED`); table `decision_record` (`id uuid`, `case_id →
loan_case`, `ruleset_version`, `scorecard_version`, `inputs jsonb`,
`rule_results jsonb`, `dti_numerator bigint NULL`, `dti_denominator bigint
NULL`, `score smallint NULL`, `grade char(1) NULL`, `outcome`, `reason_codes
text[]`, `request_id`, `decided_at timestamptz default now()`, all `NOT NULL`
except the four nullable ones); index on `(case_id, decided_at)`; `CREATE OR
REPLACE FUNCTION decision_record_append_only()` and a `BEFORE UPDATE OR DELETE`
row trigger raising `decision_record is append-only` (ADR-004 R4). The
entity keeps the bigint columns as strings.

`replay(record)` rebuilds `inputs` and `versions` from the record, calls
`decide()`, and returns the result; a test compares it with the stored fields
(D8).

### D6. Deciding on submit and "Run decision"

`CaseDecisionService.decide(caseId, actor, requestId)`:
1. Load the case (and applicant birth date); compute `asOfDate`.
2. `DecisionService.evaluate(applicantId, application)` (decision module):
   `ProviderGateway.gather`, outside any transaction (no row lock is held
   across provider calls), then `decide()`; returns inputs and result.
3. Nothing is written before step 4.
4. One transaction: lock the case (`FOR UPDATE`); if it is no longer
   `SUBMITTED`, throw `ConflictException` (a concurrent run decided it); insert
   the decision record; `CaseTransitionService.apply` to `APPROVED`,
   `REFERRED` or `AUTO_DECLINED` with action `DECISION_AUTO_APPROVED`,
   `DECISION_REFERRED` or `DECISION_AUTO_DECLINED` and the submitting officer as
   actor (A-30). Record, status and history commit together (non-negotiables 8,
   12); `apply` re-locks the row it already holds, which PostgreSQL allows.

`CasesService.create`: after the creation transaction commits, a newly created
case is decided by `CaseDecisionService.decide`. If that throws anything (it should
not: provider failures are inputs), the error is logged with its stack
server-side and the response is still 201 with the case as `SUBMITTED` (A-24);
the officer can use "Run decision". The 201 body is the case reloaded after
the failure, so if a concurrent "Run decision" already decided it, the body
shows that. The error log line carries the request ID and the error's stack,
and no applicant data (the engine and gateway errors never include it). An
idempotent replay never decides (it saves nothing new).

`POST /cases/:id/decision` (`@Roles('LOAN_OFFICER')`, case ID through the slice
2 UUID pipe): load the case; `canViewCase` false → 404 "Case not found." (with
the refusal warn line, as `GET`); otherwise run `CaseDecisionService.decide`, whose
status check gives 409 for any case not `SUBMITTED` (checked under the lock, so
two concurrent runs give one decision and one 409). Answers 200 with the case
view. No body is read; the session cookie is `SameSite=Lax`, so a cross-site
form cannot send it.

### D7. Simulator controls

`SimulatorFaultsService` holds a `Map` of `bureau`, `kyc-aml`, `core` → mode,
all `none` at start (A-26). `GET /simulators` and `PUT /simulators/:name`
(body `{ fault }`, `@IsIn` the four modes, `JsonOnlyGuard`) declare all three
roles. Unknown name → 404 "Simulator not found."; a change writes one info log
line `[<requestId>] simulator <name> fault=<mode> user=<userId>` (IDs only).
Responses: `{ items: [{ name, label, fault }] }` and `{ name, label, fault }`,
with `simulated: true`.

### D8. Request IDs

`requestIdMiddleware` always sets `req.requestId = randomUUID()` and the
`x-request-id` header. A caller value matching `^[A-Za-z0-9-]{8,64}$` is kept
as `req.clientRequestId` and echoed in `x-client-request-id`; anything else is
dropped. The problem-details filter's log line and the refused-read warn line
append ` client=<id>` when present. History and decision records store
`req.requestId` only (A-29).

### D9. Reserved field names

`rejectReservedKeys` middleware, registered after `rejectNulInBodies` (so the
depth and NUL answers win when they also apply), walks the parsed JSON body
with an explicit stack (no recursion, like D11/D12 of add-staff-auth) and
answers 400 with the fixed detail if any object has an own key `__proto__`,
`constructor` or `prototype`. `JSON.parse` creates `__proto__` as an own
property, so `Object.keys` sees it.

### D10. Visibility, queue and case view

- `canViewCase`: `LOAN_OPERATIONS` → status in `APPROVED`, `SIGNED`,
  `OFFER_DECLINED`, `PENDING_BOOKING_CHECK`, `BOOKED`, `BOOKING_FAILED`,
  `DISBURSED`, `DISBURSEMENT_FAILED` (everything reachable from `APPROVED`);
  officers unchanged; approvers still none (A-28).
- Referrals queue: `QueuesService.referrals(user)` selects `REFERRED` cases
  with `created_by = user.id`, newest first, each with its latest decision's
  reason codes and labels. `QueueResponse` items become typed.
- Case view gains `decision: { outcome, score, grade, dtiPercent (a string such as "16.1", from
  `formatPercentOneDecimal`, never a float), reasons:
  [{ code, label }], ruleResults: [{ rule, label, result }], providers: {
  bureau, kycAml, core: 'answered' | 'unavailable' }, rulesetVersion,
  scorecardVersion, decidedAt, simulated: true } | null`, from the latest
  record. The full inputs snapshot stays in the database (it holds bureau
  details that slice 4's review screen will present deliberately).

### D11. Console

- Case page: a "Decision" section (outcome, score and grade, DTI, reason
  labels, rule results, versions, a "Simulated provider data" label) and, for
  a `SUBMITTED` case shown to its officer, a "Run decision" button.
- Referrals queue rows: reference (link), applicant, amount, reason labels.
- `/simulators` page for all roles (header link "Simulator controls"): a
  select per simulator that `PUT`s the new mode through `/api` and shows the
  API's answer; labelled "Simulated services: demo only".
- The "New application" form's success path is unchanged (it opens the case,
  which now shows its decision).

### D12. Tests that change with the specs

Slice 2 tests that asserted `SUBMITTED` right after `POST /cases`, one history
entry, or a reused `x-request-id` are updated to the modified scenarios. The
case-lifecycle tests that place cases in `SUBMITTED` by SQL are unaffected.
The app e2e P2 tests change to the new requirement. Nothing is skipped or
deleted.

## Risks / Trade-offs

- [The decision runs inside the submit request] → bounded by one parallel
  timeout (about 3 s worst case); acceptable for a staff console demo.
- [Fault modes are global to the API process] → a demo switch affects every
  user; acceptable and labelled (A-26).
- [An unexpected decision error leaves a `SUBMITTED` case] → logged, visible
  in "My applications", fixed with "Run decision".
- [Automated decisions name the officer as actor] → the action and the
  decision record show the engine decided (A-30).
- [`asOfDate` is the creation date even if "Run decision" runs later] → keeps
  the age rule tied to the application date, as the domain states.

## Migration Plan

One new migration; nothing applied is edited. `db:migrate` (or `db:reset`
locally). Rollback: `db:revert` drops the decision record table, its trigger,
function and enum.
