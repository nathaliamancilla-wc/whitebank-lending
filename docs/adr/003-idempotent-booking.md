# ADR-003: Idempotent booking and disbursement

Status: Accepted (2026-11-28). Corrected 2026-11-29 (change align-with-brief): names now match the schema (`case_id`, `<caseId>`), approved by Nathalia; no rule changed.

## Context

A loan booked twice, or money disbursed twice, is the most expensive bug this
system can have. Duplicates come from double-clicks, browser retries, two staff
acting at once, and, hardest, a core call that times out: we cannot tell
whether the account was created before the timeout. Blindly retrying could
create a second loan.

## Decision

- R1: The core booking call carries an idempotency key derived on the server
  from the case: `book-<caseId>`. Disbursement uses `disburse-<caseId>`. Retries, from any user or device, reuse the same key.
- R2: The simulated core and disbursement services remember every key they have
  processed and return the original result for a repeated key, as a real core
  with idempotency support would.
- R3: The database enforces uniqueness: `loan_account.case_id` and
  `disbursement.case_id` are `UNIQUE` (as are their idempotency keys).
- R4: The booking-approval and retry endpoints lock the case row
  (`SELECT ... FOR UPDATE`) and check the state inside the transaction, so two
  concurrent requests serialize and the second sees the state already changed.
- R5: A repeated request for a case that is already `BOOKED` or `DISBURSED`
  returns 200 with the existing account and disbursement, not an error and not
  a new record (B4).
- R6: A core timeout or outage moves the case to `BOOKING_FAILED` with the
  error recorded; retry is an explicit action by loan operations (X2).
- R7: The UI disables the button while a request is in flight, as a
  convenience only.

## Alternatives considered

- **Client-generated `Idempotency-Key` header stored per request:** standard
  for public APIs, but a new browser tab would generate a new key; a server
  key derived from the application is stronger here because there is exactly
  one booking per application.
- **Lock or state check alone:** prevents concurrent duplicates in our database,
  but not a duplicate in the core after a timeout.
- **Unique constraint alone:** catches the duplicate only after the core has
  already created a second account.

## Consequences

- Easier: retry is always safe; the demo can show a timeout then a retry.
- Harder: needs a real transaction with a row lock, so tests run on Postgres.
- Limitation: one database instance; no distributed locking. Disbursement
  after a successful booking is a second step that can fail separately; it has
  its own key and retry.
- Reconsider if: one application can have several bookings (tranches, PRD
  LND-BKG-006), which would need a key per tranche.
