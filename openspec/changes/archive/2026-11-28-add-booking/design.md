# Design: add-booking

## Context

After slice 3 an auto-approved case sits in `APPROVED`. The state machine
(`cases/case-transitions.ts`) already lists every booking transition of
docs/domain.md §9, and `CaseTransitionService.apply` is the one writer of
status plus history, on the caller's `EntityManager`. Providers are called
through ports in `packages/contracts` with a bounded, abort-raced call in
`decision/provider-gateway.ts`. Append-only tables use a row trigger per
table; TRUNCATE is not covered (PR #3 known issue). Loan operations already
see every case from `APPROVED` on (A-28).

## Goals / Non-Goals

Goals: F1 end to end; ADR-003 idempotency with a real row lock, server keys
and unique constraints; ADR-001 schedule from the core with reconciliation
checked by lending; maker-checker compared on stored user IDs; every failure
recoverable by an explicit retry; confirm dialogs.

Non-goals: referral approval and counter-offers (slice 5), offer expiry,
cancellation or reversal, tranches, persisting simulator memory.

## Decisions

### D1. Two new modules; the case view stays in `cases/`

- `apps/api/src/offers/`: `OffersController` (`POST /cases/:id/offer/acceptance`,
  `POST /cases/:id/offer/decline`), `OffersService`, `OfferAcceptance` entity,
  `offer-terms.ts` (terms from case + decision grade).
- `apps/api/src/booking/`: `BookingController` (`POST /cases/:id/booking`,
  `.../booking/approval`, `.../booking/rejection`, `.../booking/retry`,
  `.../disbursement/retry`), `BookingService` (orchestration), `BookingSteps`
  (the locked core and disbursement steps), entities, `checklist.ts`,
  `core-reply.ts` (reply validation).
- `cases/` keeps visibility (`CasesService.assertVisible`, made public as
  `assertVisible`) and the case view: `loadView` also reads the offer,
  booking, account, schedule, disbursement and attempts (entity imports only,
  no module cycle). `CasesModule` exports `CasesService` and
  `CaseTransitionService`; `OffersModule` and `BookingModule` import it.
- Every new route: `@Roles` (officer for offer routes, loan operations for
  booking routes), `JsonOnlyGuard`, the UUID `caseIdPipe` (moved to
  `cases/case-id.pipe.ts` so all three controllers share it), `@HttpCode(200)`,
  returns `CaseView`. The actor is `@CurrentUser()` only (non-negotiable 4).
  Bodies: approve and retries take an empty DTO class, so
  `forbidNonWhitelisted` refuses any field.

Rejected: putting everything in `cases/` (one oversized module, against
"one Nest module per feature").

### D2. Data model (one migration `CreateBooking`)

All money `BIGINT` centavos with `centavosTransformer`; rates `smallint` bp.

| Table | Key columns and constraints |
|---|---|
| `offer_acceptance` | `case_id` PK → loan_case; `amount_centavos`, `tenor_months`, `grade char(1)`, `monthly_rate_bp`, `interest_centavos`, `total_repayable_centavos` (CHECK total = amount + interest); `esign_key` UNIQUE, `envelope_id`, `signed_at`; `recorded_by` → staff_user; `request_id`; `recorded_at` |
| `booking_preparation` | `id` uuid PK; `case_id`; `prepared_by`; `checklist jsonb`; `request_id`; `prepared_at`; UNIQUE (`id`, `case_id`, `prepared_by`) |
| `booking_check` | `id`; `preparation_id` UNIQUE; `case_id`; `prepared_by`; `checked_by`; `outcome booking_check_outcome` (`APPROVED`, `REJECTED`); `reason text NULL`; FK (`preparation_id`, `case_id`, `prepared_by`) → booking_preparation (`id`, `case_id`, `prepared_by`); CHECK `checked_by <> prepared_by`; CHECK (`outcome = 'REJECTED'`) = (`reason IS NOT NULL`); partial UNIQUE (`case_id`) WHERE outcome = 'APPROVED' |
| `loan_account` | `id`; `case_id` UNIQUE; `idempotency_key` UNIQUE; `account_number` UNIQUE; `principal_centavos`, `interest_centavos`, `total_centavos` (CHECK sum); `monthly_rate_bp`, `tenor_months`, `booking_date date`; `request_id`; `created_at` |
| `loan_schedule_row` | PK (`loan_account_id`, `installment_number`); `due_date`; `principal_centavos`, `interest_centavos`, `total_centavos` (CHECK sum) |
| `disbursement` | `id`; `case_id` UNIQUE; `loan_account_id` UNIQUE; `idempotency_key` UNIQUE; `reference` UNIQUE; `amount_centavos`; `disbursed_at`; `request_id`; `created_at` |
| `booking_attempt` | `id` identity; `case_id`; `kind booking_attempt_kind` (`BOOKING`, `DISBURSEMENT`); `idempotency_key`; `outcome booking_attempt_outcome` (`SUCCEEDED`, `FAILED`); `failure_reason provider_failure NULL` (`outage`, `timeout`, `malformed`; CHECK present iff failed); `actor_id`, `actor_role`; `request_id`; `attempted_at` |

The maker-checker rule is also in the database: `booking_check` copies
`case_id` and `prepared_by` through a composite foreign key, so the copies
cannot lie (nor point at another case's preparation), and a
CHECK refuses `checked_by = prepared_by`. The service check (D5) is the
control that answers 403; the constraint is the backstop.

`simulated` is not stored: every record of these tables comes from a
simulator in this MVP, and the view marks them `simulated: true` (ADR-005 R5).

### D3. Append-only, including TRUNCATE (A-36)

One generic function `refuse_append_only_change()` raising
`'<table> is append-only'` from `TG_TABLE_NAME` (CREATE OR REPLACE, since
`db:reset` keeps functions). The seven new tables get a row trigger
`BEFORE UPDATE OR DELETE` and a statement trigger `BEFORE TRUNCATE`.
`case_history` and `decision_record` get a `BEFORE TRUNCATE` statement trigger
with the same function; their existing row triggers stay (never edit an
applied migration). PostgreSQL fires TRUNCATE triggers on every table a
`TRUNCATE ... CASCADE` reaches, so truncating `loan_case` with CASCADE is
refused; task 2.3 checks this on the real database rather than trusting it.
Which cascaded table's trigger fires first is not promised, so the CASCADE
test asserts "<table> is append-only" for any table, not a specific one.
Without CASCADE, PostgreSQL checks foreign keys before it fires TRUNCATE
triggers, so a plain TRUNCATE of a table others reference (`loan_case`,
`booking_preparation`, `loan_account`) fails on the foreign key instead; the
data is protected either way. The tests truncate with CASCADE so the trigger
is what refuses.
`db:reset` uses `dropDatabase` (DROP, not TRUNCATE), so it is unaffected.

### D4. Money: interest and the split live in `money.ts` (ADR-001 R3–R5)

- `addOnInterestCentavos(principal, rateBp, tenor)`: BigInt
  `(P·R·T·2 + 10000) / 20000` (half-up of `P·R·T / 10000`); asserts safe,
  non-negative integers, tenor ≥ 1; result asserted safe.
- `splitLastAbsorbs(amount, n)`: `{ regular: floor(amount / n), last: amount - regular·(n-1) }`.
- `addOnScheduleAmounts(principal, interest, n)`: n rows of principal,
  interest and total built from the two splits.
- `product.ts`: `MONTHLY_RATE_BP_BY_GRADE = { A: 120, B: 140, C: 160 }` and
  `CORE_PRODUCT_CODE = 'CORE-PL-01'`. Grades D and E have no rate: a case
  cannot be approved with them, and `offerTermsFor` throws if asked.

The core simulator calls these (ADR-001 R6: the core computes the schedule;
R5: the rounding lives in one module). Lending calls `addOnInterestCentavos`
only to show the offer before signing and to check the core's reply (D7), so
both sides use the same rule.

Due dates are calendar logic, not money: `simulators/core/due-dates.ts`,
`dueDates(bookingDate, n)` on `YYYY-MM-DD` strings with UTC date arithmetic:
installment k on the booking day k months later, clamped to the month's last
day (A-43). The booking date is `manilaDate(now)` (A-31's helper, moved from
`cases/case-decision.service.ts` to `common/manila-date.ts`).

### D5. One locked step per provider call (ADR-003 R4)

Every write to a provider runs as:

```
ds.transaction(m =>
  lock loan_case row (FOR UPDATE)        -- concurrent requests queue here
  re-check status (and maker rule)       -- 409 / 403, nothing written
  call provider with key, bounded        -- lock held, at most the timeout
  validate reply                         -- unusable => 'malformed'
  insert records + attempt + transition  -- one commit (non-negotiable 12)
)
```

The lock is held across the call so two requests can never both reach the
core for the same case: the second waits, then sees the first's committed
status. The cost is a connection held up to the timeout (3 s) per in-flight
booking; with the default pool of 10 that is acceptable for this MVP (Risks).
`CaseTransitionService.apply` locks the same row again inside the same
transaction, which PostgreSQL allows.

Approve: if `PENDING_BOOKING_CHECK` and the actor is not the maker, insert the
`booking_check` (APPROVED), then the booking step. Approve or booking retry on
`BOOKED` never books again: it skips straight to the disbursement step with
`disburse-<caseId>` (a crash between the two transactions, or a
double-click, leaves `BOOKED`); on `DISBURSED` or
`DISBURSEMENT_FAILED` returns the case unchanged (200, ADR-003 R5). The maker
check runs before the replay, so the maker never gets a 200 from approve.

Booking step outcomes: success → insert `loan_account`, rows, attempt
SUCCEEDED, transition to `BOOKED` (`LOAN_BOOKED`); failure → attempt FAILED,
and from `PENDING_BOOKING_CHECK` a transition to `BOOKING_FAILED`
(`BOOKING_FAILED`); from `BOOKING_FAILED` (a failed retry) no transition,
since §9 has no self-transition and the attempt records the retry. The
disbursement step mirrors it (`LOAN_DISBURSED`, `DISBURSEMENT_FAILED`).

An unexpected error rolls the transaction back and answers 500: nothing is
half-written, and a retry is safe because the key is derived from the case.
"Unexpected" means an error outside the bounded call (a database write, a
bug); anything a port throws is caught by the bounded call and is a provider
failure (D6).

ADR-003 R5 says a repeat on `BOOKED` returns the existing records. This
design keeps the "never a second account" half and goes further on `BOOKED`:
it also completes the disbursement once, since `BOOKED` without a
disbursement only exists between the two steps (or after a crash) and domain
§8 says approval disburses. No record is ever duplicated.

### D6. Bounded provider call moves to `common/` (no behavior change)

`ProviderGateway.call` becomes `common/bounded-call.ts`
`callBounded(request, isValid, timeoutMs): Promise<ProviderResult<T>>`, with
`ProviderResult` moved to `packages/contracts/src/providers.ts` (a plain type
next to `ProviderFailure`); `engine.ts` imports it type-only from
`@whitebank/contracts`, which the existing "D8: the engine is pure" import
check already allows, and re-exports it so other importers are unchanged. The
gateway calls it; its tests stay as they are and must pass unchanged.
The `PROVIDER_TIMEOUT_MS` token and its factory (env `SIMULATOR_TIMEOUT_MS`,
default 3000, unchanged) move from `decision/` to a `@Global()` `ProviderCallModule` in
`common/`, imported once by `AppModule`; decision, offers and booking inject
it with the port tokens. This is the one refactor in this change, listed as its
own task because booking needs the same race-against-abort guarantee.

### D7. Ports, keys and reply checks (ADR-003 R1, ADR-005)

`packages/contracts/src/booking.ts`:

```ts
CoreBankingPort.bookLoan(req: { idempotencyKey; caseId; coreProductCode;
  principalCentavos; tenorMonths; monthlyRateBp }, signal): Promise<BookedLoan>
BookedLoan = { simulated: true; accountNumber; bookingDate; principalCentavos;
  interestCentavos; totalCentavos; monthlyRateBp; tenorMonths;
  schedule: { installmentNumber; dueDate; principalCentavos; interestCentavos; totalCentavos }[] }
DisbursementPort.disburse(req: { idempotencyKey; caseId; accountNumber;
  amountCentavos }, signal): Promise<{ simulated: true; reference; amountCentavos; disbursedAt }>
ESignaturePort.signOffer(req: { idempotencyKey; caseId; amountCentavos;
  tenorMonths; monthlyRateBp }, signal): Promise<{ simulated: true; envelopeId; signedAt }>
```

Applicant data is not sent: the case ID is enough for a simulator, and it
keeps personal data out of the calls (non-negotiable 13). Keys:
`esign-<caseId>`, `book-<caseId>`, `disburse-<caseId>`, built by one
function each in `booking/keys.ts` and `offers/` so no caller invents its own.

Lending accepts a core reply only if (`core-reply.ts`): exact keys,
`simulated: true`, principal, tenor and rate equal what was sent, interest
equals `addOnInterestCentavos` of them, total = principal + interest, the
schedule has `tenor` rows numbered 1..n with ascending `YYYY-MM-DD` dates,
each row total = its parts, and the rows sum exactly to principal and
interest; every number a non-negative safe integer; strings bounded (64).
Disbursement: amount equals the principal, reference and time well formed.
E-signature: envelope ID and time well formed. Anything else is `malformed`.

### D8. Simulators remember keys; write faults lose the reply (A-34)

`simulators/keyed-store.ts`: a `Map<key, result>` per simulator, in memory.
`simulators/apply-write-fault.ts`:

```
outage    -> throw before work
otherwise -> result = store.getOrCreate(key, doWork)   (returns the value)
timeout   -> wait for abort, then throw (reply lost; work kept)
malformed -> return MALFORMED_REPLY (work kept)
none      -> return result
```

A repeated key returns the stored result even if the request differs; lending
then rejects the mismatch as `malformed` (D7), so a wrong key can never book
different terms silently. Numbers are `SIM-PL-`, `SIM-DSB-` and `SIM-ENV-` plus 10 random hex
characters (not counters: a counter restarts at 1 with every API start and
would collide with the unique account number already stored). For tests, each simulator
exposes read-only `recordFor(key)` and `count()`; e2e tests reach them by port
token, e.g. `app.get<CoreSimulator>(CORE_BANKING_PORT)`, since the module binds
classes with `useClass` under the token only (no route exposes them). `SIMULATORS` and `ProviderName`
gain `e-signature` (label "E-signature") and `disbursement` ("Disbursement");
the console reads the list from the API, so it shows five without code
changes beyond tests.

### D9. Offer and checklist

`offerTermsFor(case, decision)`: amount and tenor from the case, grade from
the latest decision (must be `AUTO_APPROVED`; slice 5 adds approved terms),
rate from `MONTHLY_RATE_BP_BY_GRADE`, interest and total via `money.ts`.
The view shows the stored `offer_acceptance` terms from `SIGNED` on, the
computed terms in `APPROVED` and `OFFER_DECLINED` (the terms that were
declined), and no offer before.

`checklist.ts` computes three items from stored records: decision complete
(latest decision `AUTO_APPROVED`), offer accepted (`offer_acceptance` row
exists), documents signed (that row has an envelope ID and signing time).
The prepare DTO is `{ checklist: { decisionComplete, offerAccepted,
documentsSigned } }`: `checklist` carries `@IsDefined()`, `@IsObject()`,
`@ValidateNested()` and `@Type(() => ChecklistConfirmationDto)` (class-validator
skips nested validation of `undefined`, and without `@Type` the nested object
is not an instance, so neither its rules nor whitelisting would apply); each
item is `@Equals(true)` with message "Confirm this checklist item." (errors
read `checklist.documentsSigned`). Inside
the lock the service requires `SIGNED` (409 otherwise) and every computed item
passing (409 "The pre-booking checklist is not complete."), then stores the
computed checklist (not the request's) with the preparation.

A-37 mentioned 422 for unticked boxes in the up-front question; this design
uses 400 with field errors, the project's convention for invalid fields (P4,
A2). The behavior Nathalia chose (refused, re-checked) is unchanged.

### D10. Responses and messages

| Case | Answer |
|---|---|
| Success, booking or disbursement failure, idempotent replay | 200 `CaseView` |
| Maker approves or rejects own booking | 403 "You prepared this booking, so another loan operations user must check it." |
| Wrong status | 409, detail per action, e.g. "This case is not waiting for a booking check." |
| E-signature unavailable | 503 "The e-signature service is unavailable. Try again." |
| Case not visible | 404 "Case not found." (existing) |

A booking failure is a 200 because the request did its job: it recorded the
failure and moved the case to the exception queue (ADR-003 R6); the console
reads the status and the latest attempt. The e-signature failure is a 503
because nothing changed and the officer should simply try again.

### D11. History actions

`OFFER_ACCEPTED_AND_SIGNED`, `OFFER_DECLINED`, `BOOKING_PREPARED`,
`BOOKING_REJECTED`, `LOAN_BOOKED`, `BOOKING_FAILED`, `LOAN_DISBURSED`,
`DISBURSEMENT_FAILED`; actor and role from the session; request ID from the
API (A-29).

### D12. Bookings queue

`QueuesService.bookings()`: cases in `SIGNED`, `PENDING_BOOKING_CHECK`,
`BOOKING_FAILED`, `DISBURSEMENT_FAILED`, ordered by `updated_at DESC`, with
stage and, for awaiting check, the latest preparation's maker
(`{ id, displayName }`). No personal data beyond the applicant name the
referrals queue already shows.

### D13. Console

- `components/confirm-dialog.tsx`: an in-page modal (`role="dialog"`,
  `aria-modal`, labelled title, Confirm and Cancel, Escape cancels, focus on
  Cancel first). Not `window.confirm` (blocks automation, cannot be styled or
  tested in jsdom).
- `app/cases/[id]/`: `offer-section.tsx` (terms; "Simulated borrower action"
  panel for the creating officer on `APPROVED`), `booking-section.tsx`
  (checklist with checkboxes and Prepare; Approve and Reject with a reason
  field for a non-maker; a waiting note for the maker; Retry buttons on
  failed statuses; attempts list), `loan-account-section.tsx` (account,
  schedule table, disbursement, simulated labels). One shared
  `case-action.ts` helper posts JSON `{}` or a body to `/api/cases/...`,
  disables the button while in flight (ADR-003 R7) and shows the API's
  problem detail on error.
- The page learns the viewer from the existing current-user call
  (`serverApiFetch('/auth/me')`) to decide which buttons to show; the API
  remains the control (non-negotiable 1).
- `app/queues/[queue]`: the bookings queue renders three sections.

### D14. Logging

The e-signature 503 goes through the existing problem-details filter, which
logs every 5xx at error level with the request ID and no body; that is kept
(an unavailable provider is worth an error line).

Booking and disbursement failures: one warn line with request ID, case ID,
kind and failure reason. Maker refusals: one warn line with request ID, route
pattern, user ID and case ID. No names, amounts or account numbers
(non-negotiable 13).

## Risks / Trade-offs

- **Lock held during the core call** → a slow core holds a pool connection
  for up to the timeout. Bounded by the 3 s timeout; acceptable for a demo.
  Production would use a claim column and an outbox instead.
- **Simulator memory resets on restart** → after a restart, a retry of a
  case whose core call timed out would create a "new" simulated account.
  Lending still stores at most one per case (unique constraints), so the
  database never holds a duplicate. Documented in the proposal's out of scope.
- **Same key, different terms** → the simulator returns the original and
  lending refuses the mismatch as malformed. Cannot happen in practice since
  terms are stored at signing.
- **Two-transaction approve** (book, then disburse) → a crash in between
  leaves `BOOKED` without a disbursement; the approve replay and the
  disbursement retry both continue from `BOOKED`.

## Migration Plan

One new migration after `CreateDecisionRecord`; never edit applied ones.
`down` drops the new triggers, tables and types, and the two TRUNCATE
triggers on existing tables. The user's dev database needs `pnpm db:migrate`
(or `db:reset`) after pulling.
