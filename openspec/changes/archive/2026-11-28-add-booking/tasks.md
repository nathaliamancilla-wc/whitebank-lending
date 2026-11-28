# Tasks: add-booking

Prerequisite (human): PostgreSQL running locally. Every e2e `describe` builds
its own app and starts from `resetTestDatabase()`. Simulator modes are reset to
`none` between tests (fresh app, or `PUT /simulators/:name` back to `none`);
tests that need a short timeout set `SIMULATOR_TIMEOUT_MS=200` as the
credit-decision e2e tests already do. One `core` switch drives both the
decision's relationship lookup and booking, so X2 setups switch `core` only
after the case is decided and prepared. Shared e2e helpers for signing,
preparing and approving go in `apps/api/test/booking.ts`.

## 1. Contracts, money and product constants

- [x] 1.1 Add `packages/contracts/src/booking.ts` (design D7): the `BookLoanRequest` and `BookedLoan` types (the `bookLoan` method joins `CoreBankingPort` in task 3.3, together with its simulator, so the API keeps compiling), `DisbursementPort` with its request and reply, `ESignaturePort` with its request and reply, tokens `DISBURSEMENT_PORT` and `E_SIGNATURE_PORT`; extend `ProviderName` with `e-signature` and `disbursement`; export from `index.ts`; update the stale slice comments in `index.ts` and `providers.ts`; verify `pnpm --filter @whitebank/contracts build` and the API typecheck pass
- [x] 1.2 Add to `apps/api/src/common/money.ts` `addOnInterestCentavos`, `splitLastAbsorbs` and `addOnScheduleAmounts` (design D4, BigInt, half-up once), and fix its header comment that still says interest arrives in slice 5; unit tests in `money.spec.ts`, all passing:
  - `B3: Joel's counter-offer schedule matches docs/domain.md` (12000000 / 36 / 160 bp → interest 6912000; rows 1–35 total 525333, row 36 525345; sums 18912000)
  - `B3: interest is rounded half-up once` (1000050, 1000049, 1000051 centavos / 1 month / 100 bp → 10001, 10000, 10001; each schedule sums exactly)
  - `B3: the schedule total equals principal plus interest to the centavo` (Maria 10000100 / 7 / 120 bp → interest 840008; rows 1–6 1428585 + 120001, row 7 1428590 + 120002; plus a sweep of every tenor 6–36 for three principals asserting exact sums)
  - unsafe or negative inputs and tenor 0 throw
- [x] 1.3 Add to `apps/api/src/cases/product.ts` `MONTHLY_RATE_BP_BY_GRADE` (A 120, B 140, C 160) and `CORE_PRODUCT_CODE`; extend `product.spec.ts` to assert the rates match docs/domain.md §3; move `manilaDate` to `apps/api/src/common/manila-date.ts` (design D4) and update its importers; verify all API unit tests pass

## 2. Migration, entities and append-only tables

- [x] 2.1 Add migration `CreateBooking` (design D2, D3): the seven tables, enum types, uniqueness and CHECK constraints, the composite maker foreign key (`preparation_id`, `case_id`, `prepared_by`), `refuse_append_only_change()`, row and TRUNCATE triggers on the new tables, and TRUNCATE triggers on `case_history` and `decision_record`; a `down` that removes all of it; register it in `migrations/index.ts`; verify `db:reset` and `db:migrate` run on the dev database
- [x] 2.2 Add the TypeORM entities in `offers/` and `booking/` (`centavosTransformer` on every money column, `update: false` on append-only columns) and register them in `ENTITIES` in `apps/api/src/database/data-source.ts`; verify the API typecheck passes
- [x] 2.3 E2e tests in `apps/api/test/append-only.e2e-spec.ts` (direct SQL on the test database), all passing:
  - `B6: the history cannot be truncated` (TRUNCATE `case_history` → "case_history is append-only"; TRUNCATE `loan_case` CASCADE → some "<table> is append-only"; rows unchanged)
  - `D8: decision records cannot be truncated`
  (the CASCADE assertion accepts any "<table> is append-only" message, design D3)
  - `B4: the database refuses a second account or disbursement` (second `loan_account` and `disbursement` insert for one case each fail on a unique constraint)
  - a `booking_check` with `checked_by = prepared_by`, one whose `prepared_by` differs from its preparation's, and one whose `case_id` differs from its preparation's, are all refused by the database (design D2 backstop)
  The two "cannot be changed or removed" scenarios run in group 6 once the records can be created through the API.

## 3. Simulators

- [x] 3.1 Move `ProviderResult` to `packages/contracts/src/providers.ts` (engine imports it type-only and re-exports it; design D6), move the bounded call to `apps/api/src/common/bounded-call.ts` and the timeout token and factory to a global `ProviderCallModule` (design D6); `ProviderGateway` uses them; the existing `provider-gateway.spec.ts`, `engine.spec.ts` (including "D8: the engine is pure") and credit-decision e2e tests pass unchanged
- [x] 3.2 Add `simulators/keyed-store.ts`, `simulators/apply-write-fault.ts` and `simulators/core/due-dates.ts` (design D4, D8); unit tests in `simulators.spec.ts` and `due-dates.spec.ts`, all passing:
  - `B3: due dates fall monthly on the booking day, clamped to month end` (2027-01-31 × 6 → 02-28, 03-31, 04-30, 05-31, 06-30, 07-31; a leap year 2028-01-31 → 2028-02-29; a 15th stays the 15th)
  - write-fault behavior: `outage` throws and stores nothing; `timeout` stores then settles only on abort; `malformed` stores and returns the wrong shape; `none` returns the stored result
- [x] 3.3 Add `bookLoan` to `CoreBankingPort` and `CoreSimulator.bookLoan`, `DisbursementSimulator` and `ESignatureSimulator` with counters and `recordFor`/`count` (design D7, D8); bind `DISBURSEMENT_PORT` and `E_SIGNATURE_PORT` in `simulators.module.ts`; add both to `SIMULATORS`; unit tests in `simulators.spec.ts`, all passing:
  - `B3: Joel's counter-offer schedule matches docs/domain.md` (through `bookLoan`: account number, Manila booking date, schedule from `money.ts`, `simulated: true`)
  - `B4: the same booking key returns the same account`
  - `B4: the same disbursement key returns the same reference`
  - `X2: a timed-out booking was still created`
  - `X2: a booking during an outage creates nothing`
  - `B3: interest is rounded half-up once` (through `bookLoan`, the three principals of the spec)
  - the same for e-signature keys (`esign-<caseId>` → same envelope)
- [x] 3.4 Extend `apps/api/src/decision/no-simulator-imports.spec.ts` to scan `src/offers` and `src/booking` too; verify it passes
- [x] 3.5 Update `apps/api/test/simulators.e2e-spec.ts` for five simulators (spec change, not a weakened test): `X1: a user switches the bureau to outage and back`, `X1: invalid simulator settings are refused` (the unchanged-modes map) and `X1: modes start as none on a fresh API` (five `none`); add `X2: a user switches the disbursement service to timeout`; verify all simulator e2e tests pass

## 4. Offer and simulated borrower action (API)

- [x] 4.1 Add `offers/offer-terms.ts` and the offer view (design D9); extend `CaseView` with `offer` (computed in `APPROVED`, stored from `SIGNED`, null before); move the case-ID pipe to `cases/case-id.pipe.ts`; make `assertVisible` public; export `CasesService` and `CaseTransitionService` from `CasesModule`
- [x] 4.2 Add `OffersModule` with `POST /cases/:id/offer/acceptance` and `POST /cases/:id/offer/decline` (design D1, D5, D10, D11): officer role, JSON only, empty DTO, visibility check, locked step with `esign-<caseId>`, reply check, 503 on e-signature failure; register in `AppModule`
- [x] 4.3 E2e tests in `apps/api/test/loan-offers.e2e-spec.ts`, all passing:
  - `B5: Maria's auto-approved case shows its offer`
  - `B5: a referred or declined case has no offer`
  - `B6: acceptance and signature move the case to Signed`
  - `B7: acceptance outside Approved is a conflict`
  - `R4: only the creating officer records the borrower's answer`
  - `P4: acceptance takes an empty JSON body only`
  - `U2: e-signature outage keeps the case Approved`
  - `U2: a retry after a lost e-signature reply returns the original envelope` (envelope equals `recordFor('esign-<caseId>')` taken while the timeout was on)
  - `B6: a declined offer closes the case`
  - `B7: declining outside Approved is a conflict`
  - `R4: only the creating officer records the decline`
  - `B6: a stored signature cannot be changed or removed` (UPDATE, DELETE, TRUNCATE on `offer_acceptance` each fail "offer_acceptance is append-only")

## 5. Prepare and reject a booking; maker-checker (API)

- [x] 5.1 Add `booking/checklist.ts`, the checklist view on `CaseView` (design D9), the prepare DTO (nested `@Equals(true)` items) and the reject DTO (trimmed reason, 1–500 characters)
- [x] 5.2 Add `BookingModule` with `POST /cases/:id/booking` and `POST /cases/:id/booking/rejection` (design D1, D5, D9, D10, D11): loan operations role, JSON only, locked step, server re-check of the checklist, maker rule by stored user ID with the D14 warn line (a case with no preparation answers 409, never 500); booking view (maker, checker, outcome, reason) on `CaseView`; register in `AppModule`
- [x] 5.3 E2e tests in `apps/api/test/loan-booking.e2e-spec.ts`, all passing:
  - `B1: a signed case passes every checklist item`
  - `B1: an unsigned case fails the signature items`
  - `B1: the maker prepares a signed case`
  - `B1: an unconfirmed checklist item is refused`
  - `B1: a case that is not signed cannot be prepared`
  - `B2: a rejected booking returns to Signed`
  - `B2: a rejection needs a reason`
  - `B7: rejecting outside Pending booking check is a conflict` (the disbursed case is set up with `insertCaseInStatus` from `apps/api/test/cases.ts`, since approval arrives in group 6)

## 6. Approve, book, disburse, fail and retry (API)

- [x] 6.1 Add `booking/keys.ts`, `booking/core-reply.ts` (design D7 checks; unit tests in `core-reply.spec.ts`: a valid reply passes; a wrong principal, rate, interest, row count, row sum, date order, extra key or unsafe number each fails) and `BookingSteps` (booking step and disbursement step per design D5, attempts and transitions in one transaction, D14 warn lines)
- [x] 6.2 Add `POST /cases/:id/booking/approval`, `POST /cases/:id/booking/retry` and `POST /cases/:id/disbursement/retry` (design D5, D10); loan account, schedule, disbursement and attempts on `CaseView`, each marked `simulated: true`
- [x] 6.3 E2e tests in `apps/api/test/loan-booking.e2e-spec.ts`, all passing:
  - `R5: the maker's own approval is refused` (approve and reject: 403, no attempt, no core record for `book-<caseId>`; the warn line has request ID, route, user ID and case ID only)
  - `R5: roles swapped, the rule still holds`
  - `B2: maker prepares, checker approves: one account, one schedule, one disbursement`
  - `B3: the schedule total equals principal plus interest to the centavo` (Maria ₱100,001 / 7 months through the API)
  - `B5: status, decision, offer, account, schedule and disbursement agree`
  - `B4: a repeated approval returns the same account`
  - `B4: a double-clicked approval books once` (two concurrent approvals; `recordFor('book-<caseId>')` and `recordFor('disburse-<caseId>')` each exist once, and the case has exactly one BOOKING attempt and one DISBURSEMENT attempt)
  - `B4: a booked case without a disbursement is disbursed once, never booked again` (reach `BOOKED` without a disbursement by making the `Disbursement` insert fail once with `jest.spyOn` on `EntityManager.insert`, as `credit-decision.e2e-spec.ts` does for decision records: the first approval answers 500 and leaves `BOOKED`; the case has exactly one BOOKING attempt, so the core was asked once)
  - `B7: approving outside Pending booking check is a conflict`
  - `X2: a core timeout moves the case to Booking failed`
  - `X2: an unusable core reply is a failure, not a booking`
  - `X2: a retry after a core timeout creates exactly one account`
  - `X2: a retry while the core is still down keeps the case in the exception queue`
  - `B7: retrying a booking that has not failed is a conflict`
  - `X2: a disbursement timeout and retry disburse exactly once`
  - `B7: retrying disbursement before booking is a conflict`
  - `B6: attempts trace a failure and its retry`
  - `B6: booking records cannot be changed or removed` (UPDATE and DELETE on each of the six tables → "<that table> is append-only"; TRUNCATE ... CASCADE on each → any "<table> is append-only", design D3)
  - `P4: booking actions refuse non-JSON and extra fields`
  - `R3: an approver or loan officer cannot use the booking API`
- [x] 6.4 E2e test in `apps/api/test/simulators.e2e-spec.ts`: `X2: a stuck core cannot hang a booking` (default 3 s timeout; approval answers within 5 s with `BOOKING_FAILED`); verify it passes

## 7. Queues, case view and access control (API)

- [x] 7.1 Fill the bookings queue (design D12) and update the work-queues wording; e2e tests in `apps/api/test/queues.e2e-spec.ts`: `B2: the bookings queue shows each stage`; the existing queue tests still pass
- [x] 7.2 E2e test in `apps/api/test/cases-read.e2e-spec.ts`: `A3: a disbursed case reads the same after a restart` (second app instance on the same database); verify it passes
- [x] 7.3 Update the access-control wording "until the referral-approval change" (spec only; the existing R4 tests are unchanged and must pass). Extend `R6: protected route without a session is refused` in `apps/api/test/access-control.e2e-spec.ts` with the seven new routes; verify it and `R6: every registered route is public or declares roles` pass

## 8. Console

- [x] 8.1 Add `components/confirm-dialog.tsx` and `app/cases/[id]/case-action.ts` (design D13); mirror the new view types in `lib/cases.ts`; unit test the dialog (Escape and Cancel send nothing; Confirm calls once; the button is disabled while in flight)
- [x] 8.2 Add `offer-section.tsx` with the "Simulated borrower action" panel; tests in `offer-section.test.tsx`: `U1: accepting the offer asks for confirmation first`, `U3: the borrower panel says it is simulated` (and the panel is absent for other roles and statuses)
- [x] 8.3 Add `booking-section.tsx` and `loan-account-section.tsx`; the case page fetches the case first (so a 404 still shows not-found) and then `/auth/me`; update `case-detail.test.tsx` so its fetch mock answers by URL (case body for `/cases/<id>`, the user for `/auth/me`), its fixtures carry the new view fields, and "A3: console case page shows the same after a reload" asserts one no-store case fetch per load (same assertion, adjusted for the second URL; not weakened) and the R4 not-found test still passes; tests in `booking-section.test.tsx`: `U1: approving a booking asks for confirmation first`, `U1: the maker sees no approve button on their own booking`, `U1: preparing needs every box ticked`, `U3: the loan account and disbursement are labelled simulated`
- [x] 8.4 Bookings queue sections in `app/queues/` (an empty bookings queue still shows "No cases in this queue yet" exactly once, so "R1: empty queue shows a clear message" passes unchanged); test `X2: console shows the exception queue` in `queue-view.test.tsx`; update `simulator-controls.test.tsx` for `U3: console simulator controls are labelled simulated` with five simulators; verify `pnpm --filter @whitebank/backoffice test` passes

## 9. Docs and integration

- [x] 9.1 Update AGENTS.md "Where to edit" (offers and booking modules, bounded call in `common/`), README (booking walk-through and the simulator controls), docs/domain.md §8 (first due date, A-43; disbursement amount) and §10 (e-signature failure, disbursement retry); `.env.example` unchanged unless a new variable appears
- [x] 9.2 `pnpm build && pnpm test` green (API unit and e2e, console), `pnpm exec openspec validate add-booking --strict` passes
- [x] 9.3 Manual walk in Chrome on the dev servers, recorded in `openspec/changes/add-booking/verification.md`: F1 (Paolo submits Maria ₱150,000 / 24 → accepts and signs → Marco prepares → Ella approves → Disbursed, schedule shown), X2 (core timeout → Exceptions → retry → one account), maker sees no approve button, each confirm dialog
- [x] 9.4 Commit with the evidence-log row in `docs/ai-evidence-log.md`
