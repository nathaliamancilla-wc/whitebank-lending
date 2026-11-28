# Design: add-loan-application

## Context

See proposal.md for why. Slice 1 left a NestJS API with global guards
(throttle → session → roles, deny by default), a problem-details filter whose
titles already include 409 "Conflict" and 422 "Business rule not met", a
global `ValidationPipe` (whitelist, forbid undeclared fields, field errors as
`{ field, messages }`), body middleware that refuses unreadable, too-deep and
NUL-containing JSON (add-staff-auth D10–D12), TypeORM with explicit migrations
(`synchronize: false`), and an e2e suite on real PostgreSQL that resets the
database per suite (`dropDatabase` → migrate → seed). The console calls the
API through its `/api/*` same-origin rewrite (add-staff-auth D7) and renders
pages as server components that forward the session cookie.

Two facts from the installed libraries shape this design:
- TypeORM 0.3.31 `dropDatabase` (PostgreSQL `clearDatabase`) drops views,
  tables and enum types only. A standalone sequence or a PL/pgSQL function
  survives `db:reset`, so a migration that creates one with plain `CREATE`
  fails on the next reset.
- `jsonwebtoken` 9.0.3 `verify` already rejects an `exp` that is present but
  not a number ("invalid exp value"); it skips the expiry check entirely when
  `exp` is absent. Only the missing case is open.

## Goals / Non-Goals

**Goals:**
- One place that owns case status changes (`CaseTransitionService`), so slices
  3–5 add endpoints without touching the rules for locking, 409 and history.
- Duplicate-free creation without client trust: the key is per officer and the
  comparison is against stored values.
- Every rule (limits, visibility, transitions, append-only) enforced in the API
  or the database; the console only mirrors limits for quicker feedback.

**Non-Goals:**
- No transition endpoint in this slice; the only HTTP status change is
  creation.
- No generic audit framework: history records status changes only.
- No product table or configurator: product `PL` `v1` limits are versioned
  code (docs/domain.md §11).

## Decisions

### D1. Modules and files

- `apps/api/src/applicants/`: `Applicant` entity, `ApplicantsService`
  (`list()`, `exists(id)`), `GET /applicants` (`LOAN_OFFICER`).
- `apps/api/src/cases/`: `CaseStatus` and `CASE_TRANSITIONS` (pure data),
  `LoanCase` and `CaseHistoryEntry` entities, `CaseTransitionService`,
  `CasesService` (create, list own, read one), `canViewCase()` policy,
  `CasesController`, DTOs and response views, `product.ts` with the `PL` `v1`
  limits.
- `apps/api/src/common/money.ts`: the API's money module (ADR-001 R5). This
  slice adds only `isWholePesos(centavos)` (`Number.isSafeInteger` and
  `% 100 === 0`) and the peso constants for the limits; later slices add
  interest here.
- `apps/backoffice/src/lib/money.ts`: `parsePesos(text)` and `formatPesos(centavos)`.

Alternatives: a separate `applications` module for `POST` and `cases` for
reads. Rejected: creation and reading share the entity, the visibility policy
and the transition service; splitting them adds cross-module wiring for no
boundary that matters yet.

### D2. Routes

| Route | Roles | Notes |
|---|---|---|
| `GET /applicants` | LOAN_OFFICER | `{ items, count }`: `id`, `fullName`, `birthDate` (`YYYY-MM-DD`) |
| `POST /cases` | LOAN_OFFICER | `JsonOnlyGuard`; `Idempotency-Key` header; 201 new, 200 replay |
| `GET /cases` | LOAN_OFFICER | the caller's own cases, newest first, `{ items, count }` |
| `GET /cases/:id` | all three | `ParseUUIDPipe`; visibility in the service; 404 if not visible |

`/cases` is the resource for both creating and reading, so the console and API
use one noun. `GET /cases/:id` declares all three roles because domain §2 lets
every role view case detail subject to the visibility rule (ADR-002 R5); the
role guard admits them and `CasesService` decides per case.

### D3. Schema (one migration, `CreateApplicantAndCase`)

- `applicant`: `id uuid PK`, `full_name varchar(128)`, `birth_date date`,
  `created_at`, all `NOT NULL`. Seeded with six fixed UUIDs that are valid
  RFC 4122 version 4 values (so `@IsUUID('4')` on `applicantId` accepts them,
  and slice 3's simulator fixtures can key on them) and birth dates that give the domain §4 ages on
  1 December 2026: Maria Santos 1992-05-14 (34), Joel Reyes 1999-08-02 (27),
  Ramon Cruz 1985-03-21 (41), Lito Garcia 1959-02-10 (67), Bea Flores
  1996-07-30 (30), Nico Ramos 1988-04-05 (38). The earliest next birthday is
  10 February 2027, after Demo Day. Upserted on `id`, so the seed stays
  idempotent.
- `case_status` enum: the 13 statuses of domain §9.
- `loan_case`: `id uuid PK default gen_random_uuid()`, `case_number bigint
  GENERATED ALWAYS AS IDENTITY UNIQUE` (its sequence is owned by the table, so
  `db:reset` drops it), `status case_status`, `product_code`,
  `product_config_version`, `applicant_id → applicant`, `amount_centavos
  bigint`, `tenor_months smallint`, `declared_monthly_income_centavos bigint`,
  `created_by → staff_user`, `idempotency_key varchar(64)`, `created_at`,
  `updated_at`, every column `NOT NULL` (a NULL `idempotency_key` would slip
  past `UNIQUE (created_by, idempotency_key)` and `ON CONFLICT`); `UNIQUE
  (created_by, idempotency_key)`; `CHECK`s that amounts and tenor are
  positive. The product limits are not `CHECK`s: they belong to
  product configuration `v1` and a later version may differ; the API enforces
  them (non-negotiable 1). Money columns use slice 1's `centavosTransformer`.
- `case_history`: `id bigint GENERATED ALWAYS AS IDENTITY PK` (gives a stable
  order), `case_id → loan_case`, `actor_id → staff_user`, `actor_role
  staff_role` (the role at the time), `action varchar(64)`, `from_status
  case_status NULL`, `to_status case_status`, `request_id varchar(64)`,
  `occurred_at timestamptz default now()`, all `NOT NULL` except
  `from_status`. Foreign keys are `NO ACTION`, so a
  case or staff user with history cannot be deleted.
- Append-only (A-22): `CREATE OR REPLACE FUNCTION case_history_append_only()`
  raising `case_history is append-only`, and a `BEFORE UPDATE OR DELETE ... FOR
  EACH ROW` trigger. `OR REPLACE` because `db:reset` keeps functions (Context).
  `TRUNCATE` is not blocked (row triggers do not fire on it); nothing in the
  application truncates, and `db:reset` drops tables anyway. `down()` drops
  the trigger, the function, both tables and the enum.

The reference shown to staff is `PL-` plus `case_number` zero-padded to at
least six digits, formatted in the response view (no SQL `lpad`, which would
truncate past six digits). Gaps in the numbers are possible (an `ON CONFLICT`
insert consumes a value) and harmless.

### D4. State machine and `CaseTransitionService`

`CASE_TRANSITIONS: Record<CaseStatus, readonly CaseStatus[]>` copies domain §9
exactly:

```
SUBMITTED             -> AUTO_DECLINED, REFERRED, APPROVED
REFERRED              -> PENDING_APPROVAL
PENDING_APPROVAL      -> APPROVED, DECLINED
APPROVED              -> SIGNED, OFFER_DECLINED
SIGNED                -> PENDING_BOOKING_CHECK
PENDING_BOOKING_CHECK -> SIGNED, BOOKED, BOOKING_FAILED
BOOKING_FAILED        -> BOOKED
BOOKED                -> DISBURSED, DISBURSEMENT_FAILED
DISBURSEMENT_FAILED   -> DISBURSED
AUTO_DECLINED, DECLINED, OFFER_DECLINED, DISBURSED -> (none)
```

`CaseTransitionService.apply(manager, { caseId, to, action, actor, requestId })`
runs inside the caller's transaction: `SELECT ... FOR UPDATE` on the case,
check `to` against `CASE_TRANSITIONS[current]`, throw `ConflictException`
("This case is <current> and cannot move to <to>.") if not allowed, else update
`status` and `updated_at` and insert the history row. Because the row is
locked, two concurrent transitions serialize and the second re-checks against
the first one's result (B7 concurrency scenario). Creation uses
`recordCreation(manager, case, actor, requestId)` in the same service, writing
the `APPLICATION_SUBMITTED` entry with no `from_status`. The only other write
of `status` is the creation insert in `CasesService.create` (always
`SUBMITTED`); nothing else writes `status` or `case_history`, and the task list
includes a grep check for that.

Alternatives: an optimistic `version` column (`UPDATE ... WHERE status =
:from`). It works, but a row lock also covers the checks later slices add
inside the same transaction (authority, maker-checker, ADR-002 R5; ADR-003 R4
already requires `FOR UPDATE` for booking). A state-machine library: overkill
for a table of 13 statuses.

How B7 is tested without a transition endpoint: e2e specs get the service from
the Nest test app (`app.get(CaseTransitionService)`) and run it against the
real database, with cases placed in each starting status by direct SQL setup
(the concurrency test holds transaction 1 open after its `apply` until
transaction 2 has issued its own, so it fails if the row lock is removed);
`CASE_TRANSITIONS` also gets a unit test that compares it with domain §9 edge
by edge. The 409 HTTP shape is the existing filter's (`ConflictException` →
409 problem details, title "Conflict"); a filter unit test pins it.

### D5. Creating a case, idempotently

`POST /cases`:
1. Guards: throttle, session, role `LOAN_OFFICER`, then `JsonOnlyGuard` (415
   for non-JSON, as on sign-in).
2. Pipes: body DTO (`applicantId` UUID; `amountCentavos`, `tenorMonths`,
   `declaredMonthlyIncomeCentavos` integers, `@IsInt` without implicit
   conversion, so the string "15000000" fails; range and whole-peso checks
   with messages written in pesos, e.g. "Amount must be between ₱20,000 and
   ₱500,000, in whole pesos."). The messages are fixed text kept next to the
   limits in `product.ts`, not computed from centavos (no division, ADR-001
   R5/R7), and a unit test checks that each message's peso figures equal its
   limit ÷ 100 written out in the test, so a product `v2` cannot drift from
   its messages. Then an `IdempotencyKeyPipe` on the header
   (`^[A-Za-z0-9-]{8,64}$`; failure → 400 with `errors: [{ field:
   'Idempotency-Key', ... }]`).
3. In one transaction: check the applicant exists (else 400 field error for
   `applicantId`); `INSERT ... ON CONFLICT (created_by, idempotency_key) DO
   NOTHING RETURNING id`. If a row came back: `recordCreation`, commit, 201.
   If not, the key was used: read that case and compare its `applicant_id`,
   amounts and tenor with the request; equal → 200 with the case, different →
   422 "This Idempotency-Key was already used for a different application.".
   `ON CONFLICT DO NOTHING` waits for a concurrent insert of the same key to
   commit, so simultaneous identical requests produce one case and the others
   take the replay path, without an aborted transaction to recover from.
4. `created_by` is `req.user.id` from `SessionGuard`; the DTO has no actor
   field, and the global `forbidNonWhitelisted` rejects one (R6 scenario).

A rejected request (400, 403, 415) writes nothing, so its key stays unused
(A2 scenario). Comparing stored columns instead of a body hash keeps the
check readable and needs no extra column.

Alternatives: a separate `idempotency_record` table storing the response.
Rejected: one table and one constraint are enough when the stored case is
itself the result. A server-derived key as in ADR-003: impossible before the
case exists.

### D6. Case visibility (`canViewCase`)

`canViewCase(user, case)` is a pure function in `cases/case-visibility.ts`:
`LOAN_OFFICER` → `case.createdBy === user.id`; `APPROVER` and
`LOAN_OPERATIONS` → `false` in this slice. Slice 4 (approvers: cases awaiting
approval; officers: cases they recommended) and slice 5 (operations: Approved
onward) extend it with their own spec scenarios. `GET /cases/:id` loads the
case and answers `NotFoundException('Case not found.')` both when it does not
exist and when `canViewCase` is false, so the two responses are
indistinguishable (A-19). `GET /cases` filters by `created_by` in SQL.

The response for an invisible case is exactly the missing-case 404, by
design. Server-side, `CasesService` writes one warn line before throwing when
the case exists but `canViewCase` is false: `[<requestId>] GET /cases/:id case
refused user=<userId> case=<caseId>` (access-control "Refused case reads are
logged without personal data"). Case, request and staff user IDs are allowed in
logs (non-negotiable 13 and the access-control logging requirement); applicant
IDs are not; applicant data and amounts never are. A missing case
writes no line; the filter still does not log 404s.

### D7. Case ID validation (carries add-staff-auth D12)

`@Param('id', new ParseUUIDPipe({ exceptionFactory }))`, where the factory
returns the same `BadRequestException` shape as the `ValidationPipe` (`errors:
[{ field: 'id', messages: ['The case ID must be a UUID.'] }]`). Express decodes
`%00` to U+0000 before the pipe sees it, and the UUID pattern refuses it, so no
route text reaches PostgreSQL. No route in this slice reads a query string.

### D8. Session tokens without an expiry

`SessionService.verify` returns `null` unless `typeof claims.exp === 'number'`
(and `sub` is a string, as now). The global throttle tracker uses the same
`verify`, so such a token is also treated as signed-out for rate limiting.

### D9. Console

- Shared signed-in shell: extract the body of `queues/layout.tsx` (load
  `/auth/me`, render `AppHeader`) into `components/staff-shell.tsx`, used by
  `queues/layout.tsx` and a new `cases/layout.tsx`. `AppHeader` shows "My
  applications" (`/cases`) and "New application" (`/cases/new`) to loan
  officers only (ADR-002 R8, convenience).
- `/cases`: server component; a table of reference, applicant, amount, tenor,
  status and date, each row linking to the case; an empty-state message; a 403
  shows "Your role does not allow this action.".
- `/cases/new`: server component loads `/applicants` (a 403 shows the same
  "Your role does not allow this action." message as `/cases`, and no form)
  and renders a client `ApplicationForm` (react-hook-form + zod, as the sign-in form). Fields:
  applicant (select), amount (₱), tenor (months), declared monthly income (₱).
  The zod schema mirrors the API limits for quick feedback only. On submit it
  converts pesos with `parsePesos` (digits with optional thousands commas, no
  decimals; it appends "00" to the digit string and parses that, so no float
  is involved), posts JSON to `/api/cases` with an `Idempotency-Key` made once
  per form with `crypto.randomUUID()` and reused for every retry, and keeps
  the submit control disabled while a request is in flight. A 400 maps each
  `errors[].field` to its form field (`amountCentavos` → amount, etc.) and
  shows the API message there; other errors show `detail` in an alert via the
  existing `errorMessageFrom`. A 201 or 200 navigates to `/cases/<id>`.
- `/cases/[id]`: server component reading `GET /cases/:id` on every request
  (`force-dynamic`), so a reload re-reads the database (A3). A 404 or 400
  renders Next's `notFound()` page ("Case not found"); the page shows
  reference, status, applicant name and birth date, amount, tenor, income
  (formatted with `formatPesos`), creator, and the history table (time, actor,
  role, action, from → to). `formatPesos` accepts only a non-negative
  safe integer and works on its digit string: `String(c).padStart(3, '0')`,
  the last two digits are the centavos and the rest the pesos, grouped with
  commas. No division, `toFixed` or float is involved.
- U3: the applicant picker and the case detail page carry a small label
  "Synthetic data: demo applicants only".

### D10. Logging and personal data

This slice adds exactly one log line: the warn line for a refused read of an
existing case (D6). It carries the request ID, the method, the route pattern
`/cases/:id` (not the raw URL), the user ID and, as a separate field, the case
ID (case, request and staff user IDs are allowed in logs; applicant IDs are
not). It never carries the
applicant's name, birth date, income or any amount. Applicant data appears
only in API responses to permitted staff. The problem-details filter is
unchanged: it logs only 401, 403, 429 and 5xx, with request ID, method, route
pattern, status and user ID, and still does not log 404s.

## Risks / Trade-offs

- [Visibility is narrower than domain §2 until slices 4–5] → no case reaches
  a later status before those slices, so nothing is hidden that should be
  shown; each slice widens `canViewCase` with its own scenarios.
- [A client could reuse a key across different forms by mistake] → 422 with a
  plain message; the console makes a fresh key for each new form.
- [B7 is tested through the service, not HTTP] → the service is the only
  writer of `status`, the 409 mapping is the filter's and is unit-tested, and
  slices 3–5 add HTTP-level 409 tests with their endpoints.
- [Trigger function survives `db:reset`] → `CREATE OR REPLACE`; the migration's
  `down()` drops it explicitly.
- [Birth dates fix ages only until 10 February 2027] → after that date the seed
  ages drift by a year; acceptable for the challenge, noted in the seed file.
- [No paging on "My applications"] → fine at MVP volume; add `limit` and a
  cursor when lists grow.

## Migration Plan

New migration only; nothing applied is edited. `pnpm --filter @whitebank/api
db:migrate` then `db:seed` (or `db:reset` locally). Rollback: `db:revert`
drops the new objects; slice 1 tables are untouched.
