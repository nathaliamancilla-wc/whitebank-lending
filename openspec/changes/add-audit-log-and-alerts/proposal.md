# Proposal: add-audit-log-and-alerts

## Why

Nathalia's "UI tweaks and suggestions" lists four suggestions she wants in the MVP:
- applicants aged 21 and below;
- a notification badge so staff, booking operators above all, see work waiting for them;
- an audit log page for the testing account, showing every action taken in the app;
- the audit log should reuse the history that already exists ("keep everything in one place").

She also approved a suggestion of ours: show the monthly installment on the offer, because that is how a borrower
reads a loan. It is shown as an estimate, under an ADR-001 R8 amendment she approved: the core's schedule stays the
one of record (R6). These need the API, so they ship as their own change after `polish-case-ui`.

Acceptance criteria this change touches:
- **D2** (age outside 21–65 is a knockout): the seed now has applicants either side of the boundary.
- **D3** (score and grade): the applicant aged exactly 21 is scored.
- **R4, R6** (deny by default; a role acts only within its role): the audit log is the testing account's alone.
- **B6** (every state change appears in the history): the audit log lists that history across all cases.
- **B3** (the schedule reconciles to the centavo): the offer's estimated installments add up to the total.
- **B5** (the case, decision, account and schedule agree): the offer shows the estimate beside its terms.
- **P4** (invalid requests are refused with field errors): every audit-log filter is validated, never a 500.
- **R5** (maker-checker): a booking's maker is never told to check it.
- **U2** (errors are understandable): a bell or audit log that cannot load says so plainly.

## What Changes

- **Applicants aged 19, 20 and 21.** Three synthetic applicants join the seed, with simulator profiles:
  - Kyla Mendoza (19) and Paul Villanueva (20) have good credit profiles but are knocked out on age before any score;
  - Ana Dizon (21) passes the age rule, scores 713 (grade B) for ₱60,000 over 12 months, and is auto-approved.

  `docs/domain.md` §4 lists them, and the seed's ages hold until February 2027 like the others.
- **Notification bell (every staff role).** A bell beside the signed-in user's name in the top bar:
  - Its count is the cases waiting for that user, built from the queue the console already loads for the role. A booking the user prepared is not counted, because they can't check it (maker-checker).
  - Opening it lists up to five of those cases. Each one links to the section of the case where the user acts, with a "View all" link to the queue.
  - The testing account has no queue, so it has no bell.
  - No new API: the queues already answer per role.
- **Audit log (testing account).**
  - A new read-only endpoint, `GET /audit-log`, open to the testing account only. It lists activity-history entries across all cases, newest first: who (name and role), what (action, from and to status), which case (reference), when, and the request ID.
  - Optional filters: case reference, actor username and action. It pages with "older than" cursors.
  - It reads the same append-only history table the case page shows, so nothing is written twice and no table is added.
  - A new console page, "Audit log", under Testing in the menu. It is a table with plain-language actions, the code as secondary text, links to the cases, filters, and "Older entries".
- **Estimated monthly installment on the offer.**
  - The offer gains the estimated monthly installment and the last installment, both from the money module's schedule split (the same split the simulated core uses). They are never stored and never checked against the booking. The core's schedule at booking stays the schedule of record (ADR-001 R6; R8 amended and approved by Nathalia).
  - The console shows "Est. monthly installment" in the offer's figure tiles, and names the last installment when it differs.
  - The console tolerates an API without the fields (A-80).

## Capabilities

### New Capabilities

- `audit-log`: the cross-case, read-only audit log for the testing account. It covers the endpoint, its filters and paging, its access rule, and the console page.

### Modified Capabilities

- `loan-applications`: "Seeded applicants are offered" lists nine applicants.
- `credit-decision`: a new requirement, "The seeded applicants straddle the age boundary" (D2, D3).
- `loan-offers`: "An approved case shows its offer" adds the estimated monthly and last installment (B3, B5).
- `staff-console`:
  - new requirement "The top bar shows the work waiting for the user" (the bell; R1, R5, U2);
  - "Navigation shows only the signed-in role's work" (modified): the testing account's menu includes "Audit log", and a staff user opening it is sent to their queue (R1, R4).

## Impact

- **API**:
  - a new module `apps/api/src/audit/` (controller, service, query DTO, response type), registered in the app module;
  - `apps/api/src/offers/offer-terms.ts` and `apps/api/src/cases/case-booking.view.ts` gain the installments;
  - `apps/api/src/database/seed/applicants.ts` and `apps/api/src/simulators/simulated-data.ts` gain the applicants.
- **No migration and no new table.** The audit log reads `case_history`, which is already append-only (A-22).
- **Console**:
  - `components/shell/` (topbar, the new notification bell, nav-config) and `components/staff-shell.tsx`;
  - the new `app/audit-log/`;
  - `lib/notifications.ts` and `lib/audit-log.ts`;
  - `app/cases/[id]/offer-section.tsx`;
  - `lib/cases.ts` (types).
- **Contracts**: none (the audit log is not an external port).
- **Tests**:
  - API e2e: a new `audit-log.e2e-spec.ts`; the access-control route table gains the route; `seed.e2e-spec.ts` goes from 6 to 9 applicants; `applicants.e2e-spec.ts` lists nine; credit-decision covers D2 and D3 for the new applicants; the loan-offers B5 offer gains the installments.
  - Unit: the installments.
  - Console: notifications, bell, audit page and offer tile.

  Existing exact assertions change with the spec deltas by **adding** the new values, never by loosening (`toEqual` stays `toEqual`). Each is named in its commit:
  - `seed.e2e-spec.ts` and `applicants.e2e-spec.ts`: six → nine applicants;
  - `loan-offers.e2e-spec.ts` (the three exact `offer` matches) and `test/referrals.ts` `JOEL_COUNTER_OFFER`: gain the two installment fields;
  - `shell.test.tsx`, the testing account's menu: gains "Audit log".
- **Docs**:
  - `docs/adr/001-money-and-interest.md`: the R8 amendment (estimated installment), approved by Nathalia;
  - `docs/domain.md`: §4 (applicants), §7 (the estimate), and §11 (the bell's live list is built; push, e-mail and read state stay deferred; the compliance/audit **role** stays deferred, and the testing account now has a cross-case audit log);
  - `docs/assumptions.md` A-83 to A-86, and A-68 amended (the testing account's menu adds "Audit log");
  - README (demo accounts, applicants);
  - AGENTS.md "Where to edit" gets the audit module.
- **Deploy order** (A-80): run `railway up` from this branch before the merge that redeploys the console. The live database gets the applicants from the existing `db:seed` upsert.
- **ADR rules relied on**:
  - ADR-001 R1, R4, R6 and R8 (amended): integer centavos; the last installment absorbs the remainder; the core's schedule stays the one of record; the estimate comes from the money module.
  - ADR-002 R8: the UI hides; the API refuses.
  - ADR-005 R5: simulated data is labelled.

  Also AGENTS.md non-negotiables 2 (deny by default), 3 (maker-checker), 12 (history append-only), 13 (no personal data in logs) and 15 (problem details).

## Out of scope

- Sign-ins, sign-outs and simulator fault switches in the audit log. They are not recorded in any table today, and adding an event store is more than the deadline allows (A-85).
- Read or unread state, push and e-mail for notifications. The bell shows live waiting work, not messages (A-84).
- An audit or compliance role; the testing account holds the page (domain §11).
- Exporting the audit log.

## Assumptions (to record in docs/assumptions.md)

- **A-83**: the new applicants and their profiles are synthetic. Ages hold on Demo Day and until 10 February 2027, Lito's birthday. Paul turns 21 on 3 May 2027, after which the D2 e2e test, which decides on today's date, must move his birth date, as Lito's note already says for his.
- **A-84**: the bell counts the cases waiting for the signed-in user, from their role's queue: the officer's own referrals, all approvals for the approver (including ones they may only decline), and every bookings-queue case except one awaiting a check that the user prepared. It refreshes on each page load, with no read or unread state. Nathalia chose every role.
- **A-85**: the audit log lists case history only, because every state-changing action in the app is a case history entry. Sign-ins and simulator switches are not recorded and stay deferred.
- **A-86**: the offer shows an **estimated** regular monthly installment and, when it differs, the last one, from the same split the simulated core uses. It is neither stored nor checked against the booking; the core's schedule at booking is the schedule of record (ADR-001 R6, R8 as amended). Nathalia approved the suggestion and chose the estimate over a booking-time check.
