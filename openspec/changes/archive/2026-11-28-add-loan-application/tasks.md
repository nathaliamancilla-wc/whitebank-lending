# Tasks: add-loan-application

Prerequisite (human): PostgreSQL running locally (`brew services start
postgresql@16` or `docker compose up -d`). Every e2e `describe` builds its own
app with `createTestApp()` and starts from `resetTestDatabase()`, as in slice 1.

## 1. Interfaces and pure rules

- [x] 1.1 Add `apps/api/src/cases/case-status.ts` (`CASE_STATUSES`, the 13 statuses of docs/domain.md §9; `CaseStatus` type) and `case-transitions.ts` (`CASE_TRANSITIONS`, design D4; `isAllowedTransition(from, to)`); unit test `case-transitions.spec.ts` named `B7: transition table matches docs/domain.md §9` (lists the 16 expected edges explicitly, asserts the table has exactly those and that the four end statuses have none); verify it passes
- [x] 1.2 Add `apps/api/src/common/money.ts` (`isWholePesos`, peso-to-centavo constants for ₱1, ₱20,000, ₱500,000, ₱10,000,000; integers only, ADR-001 R1/R5) and `apps/api/src/cases/product.ts` (product `PL`, configuration `v1`, amount and tenor limits, income limits from A-21, all in centavos and months); unit test `money.spec.ts` (`isWholePesos` true for 2000000, false for 2000050, 2000000.5, `Number.MAX_SAFE_INTEGER + 1`, `NaN`) and `product.spec.ts` named `A2: limit messages match the product limits` (each fixed message in `product.ts` contains the peso figures written out in the test, e.g. "₱20,000" and "₱500,000", and those figures × 100 equal the stored centavo limits); verify both pass
- [x] 1.3 Define the API shapes in `apps/api/src/cases/`: `CreateCaseDto` (design D5 validators and peso-worded messages), `CaseView` (the fields in the case-lifecycle requirement "View a case with its history", `reference` formatted as `PL-` + `case_number` padded to at least 6 digits, history oldest first), `CaseListItemView`, and `ApplicantView` in `apps/api/src/applicants/`; plus `canViewCase(user, case)` in `cases/case-visibility.ts` (design D6) with unit test `case-visibility.spec.ts` named `R4: only the creating officer can view a case in this slice` (creator → true; other officer, approver, loan operations → false); verify typecheck and the test pass

## 2. Schema, entities and seed

- [x] 2.1 Migration `CreateApplicantAndCase` (design D3): `applicant`, `case_status` enum, `loan_case` with identity `case_number`, `UNIQUE (created_by, idempotency_key)` and positivity `CHECK`s, `case_history` with identity `id` and `NO ACTION` foreign keys, `CREATE OR REPLACE FUNCTION case_history_append_only()` and its `BEFORE UPDATE OR DELETE` row trigger; `down()` drops trigger, function, tables and enum; add it to `migrations/index.ts`; verify `db:migrate`, `db:revert` and `db:migrate` again all succeed, and `db:reset` twice in a row succeeds (the function survives `dropDatabase`)
- [x] 2.2 Entities `Applicant`, `LoanCase` (money columns through `centavosTransformer`), `CaseHistoryEntry`, registered in the data source; verify `pnpm --filter @whitebank/api typecheck` and the existing e2e suite still pass
- [x] 2.3 Seed the six applicants (fixed UUIDs and birth dates from design D3, upsert on `id`, a comment noting ages hold until 10 February 2027) from `seed.ts`, called by `db:seed` and `db:reset`; extend `apps/api/test/seed.e2e-spec.ts` with `A1: applicant seed is idempotent and matches docs/domain.md §4` (seed twice → exactly six applicants, names as in §4, ages on 2026-12-01 of 34, 27, 41, 67, 30, 38; every seeded ID passes class-validator `isUUID(id, '4')`); verify it passes

## 3. Transitions and history (case-lifecycle)

- [x] 3.1 Implement `CaseTransitionService` (`apply` with `SELECT ... FOR UPDATE`, `ConflictException` detail "This case is <from> and cannot move to <to>.", status + `updated_at` update and history insert on the caller's `EntityManager`; `recordCreation` for the `APPLICATION_SUBMITTED` entry), design D4; verify typecheck
- [x] 3.2 Add a test helper in `apps/api/test/cases.ts` that inserts a case in a given status by direct SQL (test setup only) and reads a case's status and history; verify typecheck
- [x] 3.3 E2E tests in `apps/api/test/case-lifecycle.e2e-spec.ts` using `app.get(CaseTransitionService)` inside `DataSource.transaction`, each named with its AC ID, all passing:
  - `B7: every listed transition is allowed` (for each of the 16 edges: case in the from-status → apply → status is the to-status, exactly one new history entry with that from/to, actor, action and request ID)
  - `B7: an illegal transition is refused and changes nothing` (`SUBMITTED` → `BOOKED`, `SIGNED`, `SUBMITTED`: each throws `ConflictException`; status still `SUBMITTED`, history count unchanged)
  - `B7: an end status accepts no transition` (each of the four end statuses → every status: refused, unchanged)
  - `B7: concurrent transitions from the same status apply once` (transaction 1 applies `SUBMITTED` → `REFERRED` and is held open on a promise; transaction 2 then starts `SUBMITTED` → `APPROVED` and is confirmed to be waiting on the lock (`pg_stat_activity` `wait_event_type = 'Lock'`) before transaction 1 commits; transaction 2 then rejects with `ConflictException`; one new history entry matching `REFERRED`. Removing `FOR UPDATE` makes the test fail, since transaction 2 would no longer wait)
  - `B6: a change whose history entry fails is rolled back` (apply `SUBMITTED` → `REFERRED` with an actor ID that is not a staff user → rejects; status still `SUBMITTED`, history unchanged)
  - `B6: a history entry cannot be changed or deleted` (raw `UPDATE case_history SET actor_role = 'APPROVER'` and `DELETE FROM case_history` on a creation entry → each fails with "case_history is append-only"; the entry is unchanged)
- [x] 3.4 Unit test in `problem-details.filter.spec.ts`: `B7: a refused transition is 409 problem details` (`ConflictException` from the service → status 409, title "Conflict", the service's detail, request ID); verify it passes
- [x] 3.5 Verify that `CaseTransitionService` is the only writer of status and history: `grep -rnE "CaseHistoryEntry|case_history|\.status\s*=|status:\s*CaseStatus|status:\s*'SUBMITTED'" apps/api/src --include=*.ts` shows writes only in `case-transition.service.ts`, the creation insert in `cases.service.ts` (initial `SUBMITTED`), the entities, the migration and type definitions; record the command and result in the task note
  - Note (2026-11-28): ran the grep above (plus `INSERT INTO loan_case`, `update(LoanCase)`, `set({ status`) over `apps/api/src` excluding specs, migrations, entities, imports and type definitions. Writes found: `case-transition.service.ts` (status update and the only history insert) and `cases.service.ts` (the creation `INSERT ... 'SUBMITTED'`). The other `cases.service.ts` hits are reads (`find(CaseHistoryEntry)`, `toCaseView`)

## 4. Applicants endpoint

- [x] 4.1 Add the `applicants` module with `GET /applicants` (`@Roles('LOAN_OFFICER')`, `{ items, count }` ordered by name) and `ApplicantsService.exists(id)`; verify with tests 4.2
- [x] 4.2 E2E tests in `apps/api/test/applicants.e2e-spec.ts`, all passing:
  - `A1: loan officer sees the seeded applicants` (Paolo → 200, six items with `id`, `fullName`, `birthDate`; ages on 2026-12-01 as in §4)
  - `R4: other roles cannot list applicants` (Rina and Marco → 403 problem details)

## 5. Submit an application (API)

- [x] 5.1 Add `IdempotencyKeyPipe` (design D5: `^[A-Za-z0-9-]{8,64}$`, failure → 400 with an `errors` entry for `Idempotency-Key`) with unit test `idempotency-key.pipe.spec.ts` (missing, `short`, 65 characters, `has space!` → 400 with that field; `k-0001-abcd` and a UUID pass); verify it passes
- [x] 5.2 Implement `POST /cases` in `CasesController` and `CasesService.create` (design D5: `@Roles('LOAN_OFFICER')`, `JsonOnlyGuard`, applicant check, `INSERT ... ON CONFLICT DO NOTHING RETURNING`, `recordCreation` in the same transaction, replay compare → 200 or 422, `created_by` from `req.user`, request ID from `req.requestId`); register `CasesModule` in `AppModule`; verify with tests 5.3
- [x] 5.3 E2E tests in `apps/api/test/cases-create.e2e-spec.ts` (each `describe` keeps under 100 requests per user per route), each named with its AC ID, all passing; "nothing saved" is checked by counting `loan_case` and `case_history` rows before and after:
  - `A1: valid application saves as Submitted` (Maria, 15000000 / 24 / 8500000 → 201; `id`, `reference` matching `^PL-\d{6,}$`, status `SUBMITTED`, `productCode` `PL`, `productConfigVersion` `v1`, applicant, amounts as JSON numbers, creator Paolo Tan)
  - `A1: the product limits are inclusive` (2000000 / 6 and 50000000 / 36 → 201)
  - `R6: the creator comes from the session` (extra `createdBy` with Andrea's ID → 400, nothing saved; valid submission → creator is Paolo)
  - `R4: only loan officers can submit applications` (Rina and Marco → 403, nothing saved)
  - `A2: amount outside the limits is rejected` (1999900 and 50000100 → 400, `errors` entry for `amountCentavos` mentioning ₱20,000 and ₱500,000, nothing saved)
  - `A2: tenor outside the limits is rejected` (5, 37, 12.5 → 400 for `tenorMonths` mentioning 6 and 36 months, nothing saved)
  - `A2: money that is not whole pesos or not an integer is rejected` (`amountCentavos` 15000050, 15000000.5, "15000000"; `declaredMonthlyIncomeCentavos` 8500050, 0, 1000000100 → each 400 for that field, nothing saved)
  - `A2: missing field is rejected` (each field omitted in turn, then `{}` → 400 with an entry for every missing field, nothing saved)
  - `A2: unknown applicant is rejected` (random UUID and `not-a-uuid` → 400 for `applicantId`, nothing saved)
  - `A1: repeated submission returns the same case` (`k-0001-abcd` twice → 201 then 200, same `id` and `reference`; three simultaneous requests with `k-0005-abcd` → one 201, two 200, one `id`; one case and one history entry per key)
  - `A1: same key with a different body is refused` (→ 422 with the exact detail, nothing saved)
  - `A1: keys are scoped to the officer` (Andrea reuses Paolo's key → 201, new case created by her)
  - `A2: missing or malformed idempotency key is rejected` (none, `short`, 65 characters, `has space!` → 400 for `Idempotency-Key`, nothing saved)
  - `A2: a key from a rejected submission stays unused` (400 for amount, then the same key with a valid amount → 201)
  - `B6: creating a case writes the first history entry` (request with `x-request-id: trace-create-0001` → `GET /cases/:id` history has one entry: actor Paolo Tan, role `LOAN_OFFICER`, action `APPLICATION_SUBMITTED`, `fromStatus` null, `toStatus` `SUBMITTED`, a timestamp, `requestId` `trace-create-0001`)
  - `P4: non-JSON application is refused with 415` (form-encoded, `text/plain` and no `Content-Type` → 415 "Unsupported content type", no case or history entry saved)

## 6. Read cases and case visibility (API)

- [x] 6.1 Implement `GET /cases` (`@Roles('LOAN_OFFICER')`, own cases newest first, `{ items, count }`) and `GET /cases/:id` (all three roles, `ParseUUIDPipe` with the design D7 `exceptionFactory`, `canViewCase`, `NotFoundException('Case not found.')` for missing and invisible alike); verify with tests 6.2
- [x] 6.2 E2E tests in `apps/api/test/cases-read.e2e-spec.ts`, each named with its AC ID, all passing:
  - `A3: officer sees only their own cases, newest first` (Paolo two cases, Andrea one → Paolo's list has his two, newest first, count 2)
  - `R4: other roles cannot list applications` (Rina and Marco → 403)
  - `A3: data and status are unchanged after a refresh` (create → `GET /cases/:id` equals the saved fields; close the app, start a new `createTestApp()`, sign in again → same body, status `SUBMITTED`, one history entry)
  - `R4: officer opens their own case` (200)
  - `R4: another officer cannot see the case` (Andrea → 404, detail "Case not found."; status, title and detail equal to a random UUID's 404)
  - `R4: approver and operations cannot see a Submitted case` (Rina and Marco → 404 "Case not found.")
  - `R4: a refused case read changes nothing` (after Andrea's 404, Paolo reads the case: fields, status and history unchanged)
  - `P4: malformed case ID is refused` (`not-a-uuid`, `%00`, a 37-character ID → 400 with an `errors` entry for `id`; the test captures the Nest logger and asserts no error line)
  - `R6: refused case read is traceable` (captured logger: Andrea's 404 on Paolo's case writes one warn line containing the response's `requestId`, `GET`, `/cases/:id`, Andrea's user ID and the case ID, and not "Maria Santos", her birth date, "8500000" or "15000000"; a 404 for a random UUID writes no such line)
- [x] 6.3 Update `apps/api/test/access-control.e2e-spec.ts`: the route inventory's known-route list adds `GET /applicants`, `POST /cases`, `GET /cases`, `GET /cases/:id` (11 routes), and `R6: protected route without a session is refused` also calls those four (each 401, per the access-control MODIFIED delta); verify both pass

## 7. Session tokens without an expiry

- [x] 7.1 In `SessionService.verify`, return `null` unless `typeof claims.exp === 'number'` (design D8); unit test in `session.service.spec.ts` named `R1: session without an expiry is refused`: a token signed with the real secret and no `exp` (a `JwtService` with the secret and no `expiresIn`, as the `expiredSessionCookie` helper builds one) → `null`, which fails before the fix; and a token whose `exp` is the string "9999999999", built by hand (base64url header and payload, HMAC-SHA256 signature with `node:crypto`, because `jsonwebtoken.sign` refuses a non-number `exp`) → `null` (already refused by jsonwebtoken; kept as a regression guard); verify it passes and that the missing-`exp` case fails with the check removed
- [x] 7.2 E2E test in `apps/api/test/auth.e2e-spec.ts` named `R1: session without an expiry is refused` (both tokens from 7.1, as cookies on `GET /auth/me` → 401 problem details); verify it passes

## 8. Console

- [x] 8.1 Add `apps/backoffice/src/lib/money.ts` (`parsePesos`, `formatPesos`, design D9) with `money.test.ts` (`"150,000"` → 15000000, `"20000"` → 2000000, `"1,50"`, `"150000.50"`, `"-5"`, `""`, `"1e5"` → null; `formatPesos(15000000)` → `₱150,000.00`; `formatPesos(1)` → `₱0.01`; `formatPesos(0)` → `₱0.00`; `formatPesos(-1)`, `1.5` and `Number.MAX_SAFE_INTEGER + 1` throw; neither function uses `parseFloat`, `toFixed` or division, per design D9); verify it passes
- [x] 8.2 Add `apps/backoffice/src/lib/cases.ts` (`CaseView`, `CaseListItem`, `Applicant` types matching the API, status labels such as `SUBMITTED` → "Submitted", and `fieldForApiError` mapping `amountCentavos` → `amount`, `tenorMonths` → `tenor`, `declaredMonthlyIncomeCentavos` → `income`, `applicantId` → `applicant`); verify typecheck
- [x] 8.3 Extract `components/staff-shell.tsx` from `queues/layout.tsx` (no behavior change; existing console tests still pass), add `cases/layout.tsx` using it, and show "My applications" and "New application" links in `AppHeader` for `LOAN_OFFICER` only; test `R4: only loan officers see the application links` in `components/landing.test.tsx` (officer sees both links; approver and loan operations see neither); verify it passes
- [x] 8.4 Add `/cases` ("My applications": table, empty state "No applications yet", 403 message "Your role does not allow this action.") with tests in `cases/my-applications.test.tsx`: `A3: My applications lists the officer's cases` (two mocked items render newest first with reference, applicant, `₱150,000.00`, tenor, "Submitted" and a link to `/cases/<id>`; an empty list shows "No applications yet") and a mocked 403 shows the role message; verify they pass
- [x] 8.5 Add `/cases/new` (a 403 from `/applicants` shows the role message and no form) and the client `ApplicationForm` (design D9) with tests in `cases/new/application-form.test.tsx`, each named with its AC ID, all passing:
  - `U2: out-of-limit amount shows a readable error` (₱600,000 → message stating the ₱20,000 to ₱500,000 range next to the amount; `fetch` not called)
  - `U2: API field errors appear next to their fields` (mocked 400 with `errors: [{ field: 'tenorMonths', ... }]` → that message next to tenor; a mocked 422 → its `detail` in the alert)
  - `A1: successful submission opens the new case` (mocked 201 → `router.push('/cases/<id>')`; request body has centavos as integers, `Content-Type: application/json` and an `Idempotency-Key` header)
  - `A1: double-click submits once` (two quick clicks → one `fetch` call; after a mocked network error, a retry reuses the same `Idempotency-Key`)
  - `U3: synthetic applicant data is labelled` (the form shows "Synthetic data: demo applicants only" next to the applicant picker; the case-detail half is tested in 8.6)
  - `R4: new application page refuses other roles` (a mocked 403 from `/applicants` shows "Your role does not allow this action." and no form)
- [x] 8.6 Add `/cases/[id]` (design D9) with tests in `cases/[id]/case-detail.test.tsx`, all passing:
  - `A3: console case page shows the same after a reload` (rendering the page twice with the same mocked API response shows the same reference, applicant, `₱150,000.00`, 24 months, `₱85,000.00`, "Submitted", the creation history row; the page calls the API on each render, never a cache)
  - `U3: case detail labels synthetic data` (the rendered case page shows "Synthetic data: demo applicants only")
  - `R4: console shows not found for a case outside the user's role` (mocked 404 → `notFound()` called; no case data rendered)

## 9. Docs and integration

- [x] 9.1 Update `AGENTS.md` "Where to edit" with `apps/api/src/applicants/` (seeded applicants), `apps/api/src/cases/` (case record, state machine, history, visibility, product `PL` `v1` limits in `product.ts`) and `apps/api/src/common/money.ts`, and change the row "Seed users, applicants, product" to "Seed users and applicants" (the product is versioned code, design D1); add the seeded applicants to `README.md`'s run-locally notes; verify the paths exist
- [x] 9.2 Run `pnpm build && pnpm typecheck && pnpm lint && pnpm test`; verify all green and record the test counts
  - Note (2026-11-28): all green. 174 tests: API 42 unit (14 suites) and 91 e2e (8 suites), console 41 (10 files); slice 1 ended at 110. The first run failed console lint (`react-hooks/refs`: the form read a ref during render); fixed by keeping the idempotency key in lazily initialised state and calling `handleSubmit` inside the submit handler
- [x] 9.3 Manual walk in Chrome against `db:reset` data, recorded in `openspec/changes/add-loan-application/verification.md`: Paolo submits Maria ₱150,000 / 24 / ₱85,000 → detail page shows Submitted and one history row; reload → same; an out-of-limit amount and a missing field show readable errors and create nothing; "My applications" lists the case; Andrea opens the case URL → not found; Rina opens it → not found; approver header has no application links. Verify each step's observed result is written down

## 10. Review amendment: letter case in applicant IDs

Found by both reviewers in the combined review round (2026-11-28): `@IsUUID('4')` accepts an uppercase applicant ID, PostgreSQL returns UUIDs in lowercase, and the replay check compared them as plain strings, so an identical retry got 422 instead of 200. The loan-applications requirement "Submitting an application is idempotent" already requires 200; no spec change. Fixed at Nathalia's request.

- [x] 10.1 Normalize `applicantId` to lower case in `CreateCaseDto` before validation (class-transformer `@Transform`), so the insert and the replay comparison see the same text; e2e test in `cases-create.e2e-spec.ts` named `A1: an uppercase applicant ID repeats as the same request` (key `k-0006-abcd` with Maria's ID in upper case → 201; the identical request again → 200 with the same case ID; the same key with the lower-case ID → 200; one case and one history entry for the key). Verify it fails with the transform removed and passes with it
  - Note (2026-11-28): written first and run before the fix: 422 instead of 200 (the reviewers' result). With the transform: passes; full suite green, 175 tests (API 42 unit, 92 e2e; console 41)

## Workflow follow-up

- `/spec-review`, manual test and `/lending-code-review` in a fresh session, one combined round. Stopping rule set by Nathalia in this slice's brief (2026-11-28, as for slice 1 review round 4): only a security or data bug blocks; other findings go to the PR's "Known issues". This narrows AGENTS.md step 7 ("repeated until each is clean") for this slice only; AGENTS.md is unchanged.
- Archive with `/openspec-archive-change` and check what changed in `openspec/specs/`.
- One line in `docs/ai-evidence-log.md`; commit; PR `[add-loan-application] Capture personal loan applications as Submitted cases`.
