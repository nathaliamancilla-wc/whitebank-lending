# Tasks: add-referral-approval

Prerequisite (human): PostgreSQL running locally. Every e2e `describe` builds
its own app and starts from `resetTestDatabase()`. Shared e2e helpers for
recommending, approving and declining go in `apps/api/test/referrals.ts`
(`recommend`, `approveReferral`, `declineReferral`, `referredJoel`,
`pendingApproval(...)`), reusing `submitCase`, `ok` and `readCase` from `apps/api/test/booking.ts`
and its `post` helper, which task 3.2 exports. New e2e tests go in
`apps/api/test/referral-approval.e2e-spec.ts` unless a task names another
file. New tests added to an existing e2e file go in their own `describe`
with its own `resetTestDatabase()` (the existing "bookings queue (e2e)"
describe in `queues.e2e-spec.ts` does not reset between its tests, and its
B2 count must stay 3).

## 1. Interfaces, constants and the authority rule

- [x] 1.1 Add `apps/api/src/referrals/override-reasons.ts` (the four override codes with plain-language labels, the recommendation kinds, the fixed validation and refusal messages of design D3, D4, D6) and `approval-rule.ts` with `approvalBlock` (design D4); add the referral view types (design D8) to `apps/api/src/cases/case-referral.view.ts` (types only for now) and `referral: ReferralView | null` to `CaseView`; verify the API typecheck passes
- [x] 1.2 Unit tests in `apps/api/src/referrals/approval-rule.spec.ts`, all passing:
  - `V3: an approver can approve within authority and grades` (Rina ₱400,000 B; Jose ₱200,000 C exactly at his authority; Jose ₱120,000 C)
  - `V4: above the approver's authority the approval is blocked` (Jose ₱400,000 B → `ABOVE_AUTHORITY`; null authority → `ABOVE_AUTHORITY`)
  - `V4: a grade outside the approver's grades is blocked` (allowed `['A','B']`, grade C → `GRADE_NOT_ALLOWED`; the mapped detail is "This grade is outside the grades you may approve.")
  - `V3: a decline recommendation cannot be approved` (→ `DECLINE_RECOMMENDED`, checked before authority)
  - `V3: an ungraded case cannot be approved` (grade null, D, E → `NO_APPROVABLE_GRADE`)
  - null or missing authority → `ABOVE_AUTHORITY`; null allowed grades → `GRADE_NOT_ALLOWED`
  - every override code has a distinct, non-empty label that is not the code

## 2. Migration and entities

- [x] 2.1 Add migration `CreateReferralReview` (design D2): the three enum types, `recommendation` and `referral_decision` with their CHECKs, unique keys and the composite foreign key, row and TRUNCATE triggers with `refuse_append_only_change()`, and a `down` that removes all of it; register it in `migrations/index.ts`; verify `db:reset` and `db:migrate` run on the dev database
- [x] 2.2 Add the `Recommendation` and `ReferralDecision` entities in `referrals/` (`centavosTransformer` on money columns, `update: false` on every column) and register them in `ENTITIES` in `apps/api/src/database/data-source.ts`; verify the typecheck passes
- [x] 2.3 E2e tests in `apps/api/test/append-only.e2e-spec.ts` (direct SQL), all passing:
  - `R5: the database refuses a decision by the recommender` (a `referral_decision` with `decided_by = recommended_by`, one whose `recommended_by` differs from its recommendation's, and one whose `case_id` differs, are each refused)
  - a `referral_decision` with a NULL `recommended_by` or NULL `decided_by` is refused (NOT NULL)
  - a `recommendation` with kind `COUNTER_OFFER` and only one of amount or tenor, and one with a reason code but no rationale, are refused (CHECK)
  - a second `recommendation` and a second `referral_decision` for one case each fail on a unique constraint
  The "review records cannot be changed or removed" scenario runs in group 4, once the records can be created through the API.

## 3. Recommendation (API)

- [x] 3.1 Add `CasesService.assertCreator` and change `canViewCase` to take `{ decidedBy }` (design D5; `assertVisible` reads `referral_decision.decided_by` for approvers); use `assertCreator` in `CasesService.runDecision` and in `OffersService.accept` and `decline` (A-54). In `case-visibility.spec.ts`, the test asserting approvers see no case in any status (line 16) is replaced, not weakened: the access-control requirement it encoded changes in this change (approvers now see `PENDING_APPROVAL` and cases they decided). The replacement asserts: pending approval visible to both approvers; every other status not visible without `decidedBy`; a case decided by them visible; one decided by the other approver not. Verify the existing credit-decision and loan-offers R4 tests still pass
- [x] 3.2 Add `fieldErrors` to `common/field-error.ts` and `ReferralsModule` with `POST /cases/:id/referral/recommendation` (design D1, D3): `RecommendationDto`, kind-shape checks (a field sent as null counts as sent), locked step, A-45 grade check, A-47 term checks, recommendation insert and transition with `RECOMMENDED_*` actions; register in `AppModule`; export `post` from `apps/api/test/booking.ts` and add `apps/api/test/referrals.ts`
- [x] 3.3 Load the referral part of the case view (design D8) in `cases/case-referral.view.ts` and wire it into `CasesService.loadView`
- [x] 3.4 E2e tests, all passing:
  - `V1: the officer sees everything needed to review Joel's referral`
  - `V1: an auto-decided case has no referral part`
  - `V2: approve as requested needs no reason`
  - `V2: a counter-offer with a reason code and rationale is stored`
  - `V2: a decline recommendation with a reason is stored`
  - `R4: only the creating officer recommends`
  - `B7: recommending outside Referred is a conflict`
  - `B7: two recommendations at once apply once`
  - `V2: an override without a reason is refused`
  - `V2: approve as requested refuses override fields`
  - `P4: the recommendation takes JSON with known fields only`
  - `V2: counter-offer terms outside the limits are refused`
  - `V2: a counter-offer may change only the tenor`
  - `V2: an outage referral without a score can only be recommended for decline` (bureau set to `outage` before submitting, reset to `none` after)
  - `V2: a grade E referral can only be recommended for decline` (KYC/AML `outage`)
  - in `queues.e2e-spec.ts`: `V2: a recommended case leaves the referrals queue`

## 4. Approve and decline (API)

- [x] 4.1 Add `POST /cases/:id/referral/approval` and `POST /cases/:id/referral/decline` to `ReferralsController` with `DeclineReferralDto` (design D1, D4, D6, D11): approver role, JSON only, locked step with the in-lock visibility of design D4 (no recommendation → 404, recommendation but not pending → 409), recommender check, approver row read in the transaction, `approvalBlock` mapping to 409 or 403 with IDs-only warn lines, `referral_decision` insert and transition
- [x] 4.2 E2e tests, all passing:
  - `V3: Rina approves Maria's ₱400,000 referral`
  - `V3: Jose approves a counter-offer within his authority`
  - `V3: an amount equal to the authority is within it`
  - `R2: a loan officer or loan operations cannot approve` (also the decline endpoint; no approval row, no history)
  - `V4: Jose cannot approve Maria's ₱400,000 referral` (403 detail, unchanged status and history, still in both approvers' approvals queues, then Rina approves)
  - `V4: the authority check uses the recommended amount`
  - `R5: a recommender who is also an approver is refused` (design D6: SQL-inserted recommendation by Rina on a referred case moved to `PENDING_APPROVAL` by SQL)
  - `V3: a decline recommendation cannot be approved`
  - `V3: an ungraded case cannot be approved` (SQL-arranged approve-as-requested recommendation on a bureau-outage referral, design D6; detail is the no-approvable-grade 409)
  - `V3: Rina confirms an officer's decline`
  - `V4: Jose may decline a case above his authority`
  - `V3: a decline needs a reason`
  - `B7: approving or declining outside Pending approval is a conflict`
  - `B7: two approvers acting at once apply once` (the loser gets 409, never 404; run it several times in a loop within the test)
  - `B7: an approver acting on a case another approver decided gets a conflict` (asserts the fixed detail "This case is no longer awaiting approval." and that it names neither APPROVED nor DECLINED; Jose on an unrecommended referred case gets 404)
  - `B6: review records cannot be changed or removed` (UPDATE and DELETE on each → "<that table> is append-only"; TRUNCATE ... CASCADE on each → any "<table> is append-only")
  - `P4: approver actions refuse non-JSON and extra fields`
  - `R6: an authority refusal is traceable` (captured logger: one warn line with request ID, `/cases/:id/referral/approval`, Jose's ID and the case ID; no applicant name, amount or rationale)
  - `A3: an approved referral reads the same after a restart` (in `cases-read.e2e-spec.ts`, second app instance on the same database)

## 5. Offer, checklist and queues (API)

- [x] 5.1 Change `offerTermsFor` and `computeChecklist` to take the referral decision (design D7) and update `loadBookingParts`, `OffersService.accept` and `BookingService.prepare`; the existing loan-offers and loan-booking tests pass unchanged
- [x] 5.2 Fill the approvals queue and change the bookings queue (design D9): `BOOKED` as exception, amount and tenor from the signed offer
- [x] 5.3 E2e tests, all passing:
  - in `loan-offers.e2e-spec.ts`: `B5: an approved counter-offer becomes the offer`, `B5: a case awaiting approval or declined by the approver has no offer`, `B5: the signed counter-offer keeps its terms`, `R4: the approver who approved a referral cannot answer for the borrower`
  - in `loan-booking.e2e-spec.ts`: `B1: an approved referral passes the decision item`, `B3: Joel's counter-offer schedule reconciles to the centavo`
  - in `queues.e2e-spec.ts`: `V4: both approvers see the case, flagged for Jose only`, `V3: a decline recommendation is listed as decline only`, `V3: a decided case leaves the approvals queue`, `X2: a booked case without a disbursement is an exception` (reach `BOOKED` with the `jest.spyOn` insert failure already used by the B4 test), `B5: the bookings queue shows the approved counter-offer amount`; `B2: the bookings queue shows each stage` still passes
  - `B2: Joel's counter-offer from application to disbursement (flow F2)` (whole flow through the API)

## 6. Access control (API)

- [x] 6.1 E2e tests in `access-control.e2e-spec.ts`, all passing: extend `R6: protected route without a session is refused` with the three new routes; add `R4: approvers see a case once it awaits approval, not before` and `R4: an approver keeps sight of the cases they decided`; `R6: every registered route is public or declares roles` and the existing R4 tests pass unchanged

## 7. Console

- [x] 7.1 Mirror the new view and queue types in `apps/backoffice/src/lib/cases.ts`, with the recommendation kind and override reason labels and `approvalBlockFor` (design D10); unit test that `approvalBlockFor` gives the same answers as the API's rule cases of task 1.2
- [x] 7.2 Add `referral-section.tsx` and `recommendation-form.tsx` on the case page; tests in `referral-section.test.tsx`: `V1: console shows the referral trigger and the recommendation form`, `U1: recommending a counter-offer asks for confirmation first` (the posted body is `COUNTER_OFFER`, 12000000, 36, the reason code and the rationale), `U1: the console asks for a reason before an override is sent`; the form is absent for other users and statuses
- [x] 7.3 Add `approval-actions.tsx`; tests: `U1: approving asks for confirmation first`, `V4: Jose sees no Approve button above his authority`, and Decline needs a reason before its dialog sends
- [x] 7.4 Approvals rows in `app/queues/queue-view.tsx`; test `V4: console flags cases above the approver's authority` in `queue-view.test.tsx`; the empty-queue and bookings tests still pass; verify `pnpm --filter @whitebank/backoffice test` passes

## 8. Docs and integration

- [x] 8.1 Update AGENTS.md "Where to edit" (referrals module), README (F2 walk-through), docs/domain.md §6 (pointers to A-45 to A-52) and §2 (approver visibility, A-49; the role table's "approve / decline: yes, within authority" becomes "approve within authority, decline any (A-51)")
- [x] 8.2 `pnpm build && pnpm test` green (API unit and e2e, console); `pnpm exec openspec validate add-referral-approval --strict` passes
- [x] 8.3 Manual walk in Chrome, recorded in `openspec/changes/add-referral-approval/verification.md`: F2 (Joel ₱200,000 / 36 → Paolo counter-offers ₱120,000 / 36 with `THIN_FILE_REDUCE_EXPOSURE` → Rina approves → offer 1.6%, interest ₱69,120.00 → sign → Marco prepares → Ella approves → schedule rows ₱5,253.33, last ₱5,253.45, total ₱189,120.00) and V4 (Maria ₱400,000 → Jose sees the flag and no Approve; Rina approves)
- [x] 8.4 Commit with the evidence-log row in `docs/ai-evidence-log.md`

## 9. Review-round amendment (design D13–D15)

- [x] 9.1 Trim `rationale` and `reason` before validation and count their length in code points with a `MaxCodePoints(500)` validator; use `isWholePesos` for the counter-offer amount (design D13); tests in `referral-approval.e2e-spec.ts`: `V2: the rationale limit counts the trimmed text`, `V3: the decline reason limit counts the trimmed text`, `V2: the rationale limit counts characters as stored`; the existing "only spaces" and 501-character cases still get 400
- [x] 9.2 Add migration `TieReferralDecisionTerms` (design D14) and register it; verify `db:migrate`, `db:revert` and `db:migrate` on the dev database. Test-setup change, not a weakened test (design D14): the existing referral backstop tests in `append-only.e2e-spec.ts` ("R5: the database refuses a decision by the recommender", "B7: the database refuses a second recommendation or approver decision") get a `decision_record` with score and grade B for each SQL-made case, because the new BEFORE INSERT trigger runs before the constraints they assert; their assertions do not change. New tests there: `B5: the database refuses an approval that does not match its recommendation` (asserts the trigger's message), `B5: the database refuses odd amounts`; every other API test still passes
- [x] 9.3 Add `common/body-array.ts` with `rejectArrayBodies` and register it in `configureApp` (design D15); unit test in `body-array.spec.ts` (array refused, object, empty object and non-JSON passed through); e2e tests in `referral-approval.e2e-spec.ts`: `P4: an array body is refused before validation`, `P4: an empty object is still accepted where no input is taken`
- [x] 9.4 Test-only strengthening from the spec review (done before verifier run 3, test files only): the R6 log test refuses a counter-offer above Jose's authority with a distinctive rationale and asserts it is in no warn line, and the R5 test asserts the recommender-refused warn line holds IDs only; "V2: approve as requested refuses override fields" also sends `tenorMonths` and `rationale`; "V1: the officer sees everything needed to review Joel's referral" asserts each rule result is `pass`
- [x] 9.5 The approvals queue writes one warn line with the case ID only when it skips a pending case without a recommendation (design D9); e2e test in `queues.e2e-spec.ts` (own describe, captured logger): `V3: a pending case without a recommendation is left out of the approvals queue with a trace` (case put in `PENDING_APPROVAL` by SQL, absent from the queue, one warn line with its ID and no applicant name or amount)
- [x] 9.6 Update docs/acceptance-criteria.md P4 (array bodies get a fixed 4xx) and the proposal's Impact; `pnpm build && pnpm test` green; `openspec validate --strict`; commit with an evidence-log row
