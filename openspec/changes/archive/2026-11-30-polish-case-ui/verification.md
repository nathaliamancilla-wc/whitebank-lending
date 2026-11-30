# Verification: polish-case-ui

Date: 2026-11-30.

Environment:
- the local console (`next dev` on :3000, from this branch);
- the local API (:4000) on the dev database;
- Chrome, driven by Claude.

The API is unchanged by this change.

## Chrome walk, per item from Nathalia's document

| Item | What was checked | Result |
|---|---|---|
| 1. Approver's decision | Jose Santos on PL-000005 (Joel Reyes, counter-offer ₱120,000 / 36 months, within his authority). | Pass (case approved) |
| 1. Same pattern, booking check | PL-000005 was accepted by Paolo and prepared by Marco through the local API; Ella Reyes then opened "Check this booking". | Pass (booked, then disbursed) |
| 2. Offer figures | The Offer card at 1280 px. | Pass |
| 3. Sign-in | The sign-in page and its Demo accounts dialog. | Pass |
| 5. Badge overflow | The decision's Outcome tile and the overflow script at 1280, about 1,090 and 590 px. | Pass |
| 6. Section bar | The case page at each width, and the Next action links. | Pass |
| 7. Stepper | The case header at each width. | Pass |

Details:
- **1. Approver's decision**
  - "Your decision" shows the cards Approve (with "Counter-offer: ₱120,000.00 for 36 months") and Decline, nothing chosen, and "Choose approve or decline."
  - Approve shows "Approve loan". Decline shows the reason code and reason fields.
  - The dialog reads "Counter-offer: ₱120,000.00 for 36 months. The case moves to Approved … This decision is final and cannot be edited." Confirming approved the case: toast, history entry, Offer card.
- **1. Booking check**
  - Cards Approve and Reject, nothing chosen.
  - Approve shows "Approve booking", and its dialog says the action cannot be undone.
  - Confirming booked and disbursed the loan.
- **2. Offer figures**
  - Amount ₱120,000.00, Tenor 36 months, Interest ₱69,120.00 and Total repayable ₱189,120.00 each sit on one line, and the values line up across the four tiles.
  - The loan account shows Principal, Interest, Total repayable and Tenor in the same tiles.
- **3. Sign-in**
  - The heading reads "Sign in to Lending Ops" and is centred. Nathalia corrected it from "WhiteBank Lending" during apply: "Lending Ops" is the app name, `APP_NAME`.
  - The fields were cleared first, because Chrome's saved-password autofill fills them by itself. Then Demo accounts → jose.santos filled the username "jose.santos" and a non-empty password, and closed the dialog.
  - "Sign in" signed in. Paolo and Ella signed in the same way.
- **5. Badge overflow**
  - "Referred for review" sits inside its tile.
  - The overflow script reported no pill or tile value running past its box after the sweep fix below.
- **6. Section bar**
  - No section menu at any width. The header shows the reference, name and status.
  - "Go to the referral review" and "Go to the booking" scroll to their sections.
- **7. Stepper**
  - Done steps show a filled circle with a check, the current step a gold ring with its number, and later steps an outline with their number. The lines between reached steps are filled.
  - Nathalia spotted that the scroll row clipped the top of the current ring. Fixed with vertical padding on the row, and checked again in a zoom.

Changes Nathalia asked for during the walk, all made:
- the sign-in heading names the app ("Sign in to Lending Ops");
- the "Synthetic data: demo applicants only" badge sits beside the applicant's name instead of under it (U3 test unchanged);
- the stepper ring is no longer clipped.

## Overflow sweep (task 7.1)

Method: a script listed every status pill and stat-tile value whose right edge passes its tile, cell or row, and checked whether the page overflowed sideways. It ran at about 1,090 px (the narrowest Chrome window with the side panel) and at 590 px (the narrowest window Chrome would make). Screenshots were taken as well.

| Page | Finding | Fix |
|---|---|---|
| Case page, Decision card | Fact tiles bottom-aligned their values, so "27.2%" sat lower than the first line of the two-line date beside it | Compact (`sm`) stat tiles start every value on the same line; headline tiles keep bottom alignment |
| Case page, Decision card | At about 1,090 px the Knockout rules and Providers lists sat side by side in about 300 px each, and the "Answered" pill ran past its card | The two lists stack until `xl` (1280 px), like the stat grid |
| Case page, every section | Nothing else | None |
| Bookings queue (KPI tiles, table pills) | Nothing | None |

After the spec review (task 8.1), the remaining pages were walked with the same script: the referrals queue, My
applications and New application as Paolo Tan, and Simulator controls and All cases as Test Admin. Simulator
controls and All cases were also checked at 590 px. After spec review round 2 the rest were walked too: the approvals
queue as Rina Aquino at 1,087 and 590 px (its empty state; its only case had been approved in this walk), and the
referrals queue (2 rows), My applications (10 rows) and New application as Paolo Tan at 590 px. No overflow was found
on any of them, and no page overflowed sideways. Every page in task 7.1 is now checked at both widths.

Widths: a 1,024 px Chrome window gives a 1,087 px page, and Chrome would not make the window narrower than 590 px.
A 390 px viewport was therefore not checked. At 590 px the stepper's seven steps fit without scrolling.

## Tests

- Console: 204 tests in 33 files, all passing. That's 189 before the change, plus the new U1, U4, D7, A3 and R1
  tests and the review-fix tests, minus the SectionNav test, which was deleted with the component.
- Typecheck: clean. Lint: 0 errors, and the same 3 warnings that `main` already has (unused variables in
  `case-page.test.tsx`).
- `pnpm build && pnpm test` from the root: green after the review fixes (commit 17d01e4). The API has 118 unit and 263
  e2e tests, all unchanged; the console has 204.
- `git diff --stat origin/main -- apps/api packages` is empty.
