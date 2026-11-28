# Proposal: add-referral-approval

## Why

A referred case stops at Referred: nobody can act on it, so flow F2 (Joel
Reyes, thin file) and every referral the engine produces dead-end. The brief
asks for human review with segregation of duties: the loan officer reviews
and recommends, an approver with enough authority approves, and anything the
officer changes from the automated recommendation is an override with a
recorded reason. This is slice 5, the last building slice; it connects
referral review to slice 4's offer, e-signature and booking, so F2 runs end
to end.

Acceptance criteria satisfied: **V1–V4** in full; **R2** (a loan officer
calling the approve API gets 403); **R5** for overrides (whoever recommended
can never approve, compared by stored user ID); **R4** and **R6** for the new
routes and the wider approver visibility; **B6** and **B7** for the new
transitions; **B1** (the checklist's "decision or approval complete" passes
for an approved referral); **B2** (F2 end to end: maker-checker booking of a
counter-offer); **B3** for Joel's counter-offer schedule; **B5** (offer,
bookings queue and account agree on the approved terms); **U1**
(confirm dialogs on recommend, approve and decline). Flow **F2** runs from
application to Disbursed.

## What Changes

- **Referral review (V1)**: a referred case shows why it was referred (its
  reason codes as triggers), the score, grade, rule results, applicant data
  and the automated recommendation, "approve as requested" (A-08).
- **Recommendation (V2)**: the creating loan officer (A-53) recommends one of
  approve as requested, counter-offer (A-47) or decline. A counter-offer or a
  decline is an override and needs a reason code and a rationale (A-50), or
  the API answers 400. A case without grade A–C can only be recommended for
  decline (A-45). Referred → Pending approval, stored append-only.
- **Approval (V3, V4, R2, R5)**: an approver approves within their authority
  and grades, or the API answers 403 and changes nothing (V4); any approver
  may decline, always with a reason (A-51, A-52). A decline recommendation or
  an ungraded case can only be declined (409, A-45, A-46). The recommender is
  refused by stored user ID, and the database refuses a decision whose
  decider is the recommender. Pending approval → Approved or Declined.
- **Approved terms into the offer (A-38, A-56)**: an approved referral's offer
  uses the approved amount and tenor at the decision grade's rate; the
  checklist's first item passes for it; booking already uses the signed terms.
- **Approvals queue (A-48)**: every case awaiting approval, oldest first, with
  the recommendation and a flag when the signed-in approver cannot approve it.
- **Visibility (A-49)**: approvers see cases awaiting approval and the cases
  they decided.
- **Carry-overs**: "Run decision" and the borrower's answer check the creator
  explicitly (PR #3 known issue 5, A-54); a Booked case without a
  disbursement appears under the bookings queue's Exceptions (PR #4 known
  issue 1, A-55); the bookings queue shows the signed offer's amount.
- **Review-round amendment** (design D13–D15, chosen by Nathalia after
  a review round with nothing blocking): rationale and reasons trimmed before
  the length check and counted as the database counts; a database trigger
  tying an approval's outcome, terms and grade to its recommendation, plus a
  whole-peso CHECK; JSON array bodies refused with a fixed 400 (PR #4 known
  issue 2).
- **Console**: a referral section on the case page with the officer's
  recommendation form and the approver's Approve and Decline actions, each
  behind a confirm dialog; the approvals queue page. Existing plain style, no
  redesign.

## Capabilities

### New Capabilities

- `referral-approval`: review of a referred case, the officer's
  recommendation and overrides, the approver's approval within authority or
  decline, and their append-only records.

### Modified Capabilities

- `access-control`: approvers see cases awaiting approval and the ones they
  decided; the unauthenticated-route list gains the new routes.
- `work-queues`: the approvals queue lists cases awaiting approval; the
  bookings queue adds Booked-without-disbursement to Exceptions and shows the
  signed amount.
- `credit-decision`: "Run decision" checks the creator explicitly.
- `loan-offers`: an approved referral's offer uses the approved terms; the
  borrower's answer checks the creator explicitly. (The case view's new
  referral part is specified in `referral-approval`; the `case-lifecycle`
  view requirement is not re-stated.)
- `loan-booking`: the checklist's decision item passes for an approved
  referral.
- `api-errors`: an array request body is refused with a fixed 400 (review-round
  amendment, closes PR #4 known issue 2).

## Out of scope

- Requesting more information or bank statements from the borrower (A-07,
  domain §11); returning a case from the approver to the officer.
- Overrides of auto-decided cases (A-09); re-running the decision on a
  referred case after a provider outage (A-45: it can only be declined).
- Credit committee or multi-level approval; approval matrices beyond amount
  and grade (ADR-002 "reconsider if").
- An approver withdrawing or changing a decision once made.
- Console redesign: the user plans the UI after all building is done.

## Assumptions

A-45 to A-57 in `docs/assumptions.md` (A-57, an exception to A-19 for the
approver's actions after verifier run 1, confirmed by Nathalia). A-45 to A-48 were decided by Nathalia
before this proposal; A-49 to A-52 were confirmed or chosen by her in this
session's questions; A-53 to A-56 are gaps Claude filled under her
instruction to work autonomously, which she then confirmed explicitly.

## ADR rules relied on

- ADR-002 R4 (every route declares roles), R5 (authority, recommender ≠
  approver and visibility checked in the service, inside the transaction),
  R6 (actor from the session), R7 (a denied attempt changes nothing), R8 (the
  UI hides actions as a convenience only).
- ADR-004 R4 (decision records stay append-only: the human review is stored
  in its own append-only records, never by changing the decision) and R6
  (knockouts are untouched: only referred cases reach review).
- ADR-001 R1, R2, R5, R7: approved amounts in centavos, rates in basis
  points, interest through `money.ts` only, pesos formatted in the UI.
- ADR-003 R4: the case row is locked and its status re-checked inside the
  transaction, so two concurrent approvals apply once.
- AGENTS.md non-negotiables 1, 2, 3, 4, 5, 10, 12, 13, 15, 16.

## Impact

- `apps/api`: new `referrals` module (controller, service, authority rule,
  override reason codes, entities); `cases` (visibility for approvers,
  referral part of the case view, creator check helper); `offers` (terms from
  an approved referral, creator check); `booking` (checklist input);
  `queues` (approvals queue, bookings queue Booked and amount); two migrations,
  `CreateReferralReview` (two append-only tables with row and TRUNCATE
  triggers, maker-checker style backstop) and `TieReferralDecisionTerms`
  (approval follows its recommendation, design D14); `common/body-array.ts`
  (array bodies refused, D15).
- `apps/backoffice`: referral section, recommendation form, approver actions,
  approvals queue page, API types.
- `docs/`: AGENTS.md "Where to edit" (referrals module), README (F2
  walk-through), docs/domain.md §6 (A-45 to A-52 pointers), evidence log.
  Already updated with this proposal: `docs/assumptions.md` (A-45 to A-56).
- No new port or simulator: the review is internal to lending.
