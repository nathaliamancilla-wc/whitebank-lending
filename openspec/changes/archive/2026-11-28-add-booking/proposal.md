# Proposal: add-booking

## Why

An auto-approved case stops at Approved. The brief's promise is a loan that
reaches the core bank exactly once and to the centavo: the borrower accepts
and signs, one loan operations user prepares the booking, a different one
approves it, the simulated core creates the account and its schedule, and the
money is disbursed, with no duplicate even when the core times out and the
request is retried. This is slice 4 of the build plan and completes flow F1
(Maria Santos) end to end; referral approval and counter-offers (F2) follow in
slice 5. The plan swapped these two slices after slice 3 was specified, so
this change also corrects the specs and A-28 that still said "slice 4" for
approver visibility and "slice 5" for the bookings queue.

Acceptance criteria satisfied: **B1–B5** in full; **R3** (an approver calling
the booking API gets 403); **R5** for bookings (the maker can never approve
their own booking); **X2** (core timeout goes to the exception queue, and a
retry with the same key creates exactly one account; disbursement likewise);
**U1** (confirm dialogs on every consequential action); **U3** for the new
simulated services; **B6** and **B7** for the new transitions; **R4** and
**R6** for the new routes. Flow **F1** runs from application to Disbursed.

## What Changes

- **New ports and simulators** (ADR-005): `ESignaturePort` and
  `DisbursementPort`, and booking on `CoreBankingPort`, in `packages/contracts`,
  each with a simulator that has the four fault modes and remembers every
  idempotency key (ADR-003 R2). On a write, `timeout` and `malformed` perform
  the action and lose or garble the reply; `outage` does nothing (A-34).
  "Simulator controls" lists five services.
- **Money** (ADR-001): add-on interest (rounded half-up once) and the
  even split with the last row absorbing remainders, in `money.ts`. The core
  simulator builds the schedule with them and owns its due dates (A-43);
  lending checks that what the core returns reconciles before storing it.
- **Offer and simulated borrower action** (A-38, A-42): the creating officer
  records, under a "Simulated borrower action" label, that the borrower
  accepted the offer and e-signed (Approved → Signed, through the e-signature
  simulator; the terms are stored), or declined it (Approved → Offer declined).
- **Maker-checker booking**: a loan operations user ticks the pre-booking
  checklist and prepares the booking (Signed → Pending booking check, A-37); a
  different loan operations user approves it, which books the loan in the core
  and then disburses it (A-39), or rejects it with a reason (back to Signed,
  A-41). The maker is refused on approve and reject, compared by stored user ID.
- **Idempotency and failures** (ADR-003): server-derived keys
  `book-<caseId>` and `disburse-<caseId>`; unique constraints on the loan
  account and disbursement per case; the case row locked for the whole step.
  A core failure moves the case to Booking failed and a disbursement failure
  to Disbursement failed; each has an explicit retry for any loan operations
  user (A-35). A repeated approve or retry on a booked case returns the
  existing account and disbursement (200), never a new one. Every core and
  disbursement call is recorded as an append-only attempt with its outcome.
- **Bookings queue** (A-40): Signed, Pending booking check and the exception
  statuses (Booking failed, Disbursement failed) for loan operations.
- **Case view and console**: the case shows the offer, the checklist, the
  booking (maker, checker), the loan account with its schedule, the
  disbursement and the attempts. The console has the borrower, booking and
  retry actions, each behind an in-page confirm dialog (U1), and a bookings
  queue page with three sections.
- **Append-only, including TRUNCATE** (A-36, carry-over from PR #3): every
  append-only table (history, decision records and this slice's new records)
  refuses UPDATE, DELETE and TRUNCATE in the database.

## Capabilities

### New Capabilities

- `loan-offers`: the offer an approved case becomes, and the simulated
  borrower's acceptance with e-signature or decline.
- `loan-booking`: pre-booking checklist, maker-checker, booking in the core
  with its schedule, disbursement, idempotency, failure and retry.

### Modified Capabilities

- `simulated-providers`: the e-signature, core booking and disbursement
  simulators, write-fault semantics (A-34), and five services in the controls.
- `case-lifecycle`: the case view gains offer, checklist, booking, loan
  account, schedule, disbursement and attempts; history also refuses TRUNCATE.
- `credit-decision`: decision records also refuse TRUNCATE.
- `work-queues`: the bookings queue lists the cases loan operations act on.
- `access-control`: the unauthenticated-route scenario lists the new routes;
  approver visibility now waits for "the referral-approval change", not
  "slice 4".

## Out of scope

- Referral recommendation, approval, counter-offers and approver visibility
  (slice 5). Only auto-approved cases reach the offer in this slice.
- Offer expiry, fees, effective interest rate and disclosure, business-day
  calendars (docs/domain.md §11, A-11).
- Cancelling or reversing a booked loan; partial disbursements or tranches
  (ADR-003 "reconsider if").
- The maker withdrawing their own prepared booking (only a checker rejects).
- Persisting simulator idempotency memory across API restarts: the simulators
  remember keys in memory, as fault modes do (A-26); lending's unique
  constraints still prevent a second account or disbursement record.

## Assumptions

A-34 to A-44 in `docs/assumptions.md` (A-28 amended for the slice order).
A-34 to A-37 were decided by Nathalia in this session's up-front questions;
A-38 to A-44 are gaps Claude filled under her instruction to work
autonomously, which she then confirmed explicitly.

## ADR rules relied on

- ADR-001 R1–R7: centavos everywhere (`*Centavos` fields, `BIGINT`), rates in
  basis points, add-on interest half-up once, floor split with the last row
  absorbing remainders, one money module, the core calculates the schedule,
  pesos formatted only in the UI.
- ADR-003 R1–R7: server-derived keys, simulators remember keys, unique
  constraints per case, `SELECT ... FOR UPDATE` with the state check inside the
  transaction, 200 with existing records on repeat, Booking failed with
  explicit retry, button disabled while in flight (convenience only).
- ADR-005 R1–R7: ports in `packages/contracts`, injected by token, simulators
  in `apps/api/src/simulators/<provider>/`, four fault modes, `simulated: true`,
  typed `ProviderUnavailableError` with a bounded timeout, core owns schedule
  and key memory.
- ADR-002 R4–R7: every route declares its roles, visibility in the service
  layer, actor from the session, a refused request changes nothing.
- AGENTS.md non-negotiables 1, 2, 3, 4, 5, 9 (a provider failure never loses
  the case: it goes to an exception status), 10, 11, 12, 13, 14, 15.

## Impact

- `packages/contracts`: `ESignaturePort`, `DisbursementPort`, booking on
  `CoreBankingPort`, their request and reply types; `ProviderName` gains
  `e-signature` and `disbursement`.
- `apps/api`: new `offers` and `booking` modules; `simulators` gains the
  e-signature and disbursement simulators and core booking; `common/money.ts`
  gains interest and schedule split; the bounded provider call moves from
  `decision/provider-gateway.ts` to `common/` so booking reuses it (the gateway
  keeps its behavior and tests); `cases` view and visibility helpers;
  `queues` fills the bookings queue; one migration (new tables, append-only
  and TRUNCATE triggers).
- `apps/backoffice`: offer, checklist, booking, loan account and attempts
  sections on the case page; a reusable confirm dialog; bookings queue
  sections; simulator controls show five services (from the API).
- `docs/`: AGENTS.md "Where to edit" (offers and booking modules), README
  (booking walk-through), docs/domain.md §8 (first due date, A-43) and §10
  (disbursement and e-signature failures), evidence log. Already updated
  alongside this proposal: `docs/assumptions.md` (A-34 to A-43).
