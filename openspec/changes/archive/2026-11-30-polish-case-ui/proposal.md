# Proposal: polish-case-ui

## Why

Nathalia walked the deployed console and listed UI tweaks in "UI tweaks and
suggestions" (items 1, 2, 3, 5, 6 and 7). The problems she found:
- The approver's decision is a stack of buttons and fields that is hard to read.
- Its confirm dialog never says the decision is final.
- Offer figures sit at different heights.
- An outcome badge overflows its tile.
- The sign-in heading is informal, and choosing a demo account leaves the password empty.
- A sticky section bar repeats the header.
- The pipeline reads as a row of pills, not as steps.

The same patterns appear elsewhere: the booking check, the loan account figures, and other confirm dialogs. They are fixed the same way here.

This change only touches the console. It changes **no API, business rule, database or role check**.
Every rule stays enforced in the API (ADR-002 R8).

Acceptance criteria this change touches:
- **U1**: consequential actions show a confirm dialog. The final ones now say they cannot be undone, and the approver's and booking checker's choices become choice cards.
- **R1**: the demo-account picker fills in the username and the demo password.
- **V4, R5**: an approver above authority still has no way to approve, and the booking's maker still has no way to check it.
- **A3, B5**: the pipeline still marks done, current, skipped, stopped and failed stages. Only its drawing changes.
- **B6**: history still shows the plain-language action and the recorded code.
- **D7**: outcome pills keep their label and tone, and wrap inside a tile instead of overflowing.
- **U4** (new, added by Nathalia in this change): case figures, labels and the pipeline stay readable at common screen widths. It covers the figure tiles and the case page without a section menu.

## What Changes

- **Approver's decision (item 1).**
  - "Your decision" becomes two choice cards, Approve and Decline, like the officer's recommendation form above it.
  - Nothing is chosen at first.
  - Choosing Decline reveals the reason code and reason.
  - One button follows the choice: "Approve loan" or "Decline loan". It opens the confirm dialog.
  - The dialog names the terms (or the decline reason) and says "This decision is final and cannot be edited."
  - An approver above authority sees only the Decline choice and the note saying why (V4).
- **Booking check (same pattern).**
  - "Check this booking" becomes choice cards, Approve and Reject.
  - Reject reveals the reason.
  - The button "Approve booking" or "Reject booking" opens the dialog.
  - Rejecting says the booking can be prepared again.
- **Figure tiles (items 2 and 5).**
  - The offer (Amount, Tenor, Interest, Total repayable), the decision facts (Outcome, Debt-to-income, Decided, Versions) and the loan account's headline figures use one tile grid.
  - Values sit on one line and line up across tiles.
  - The grid has two columns until the page is wide enough for four.
  - A pill inside a tile wraps instead of overflowing.
- **Sign-in (item 3).**
  - The heading reads "Sign in to Lending Ops", the app's name (`APP_NAME`; Nathalia corrected it from "WhiteBank Lending", the owner, during apply), and is centred with its subtitle.
  - Choosing a demo account fills in its username and, when the console has `DEMO_PASSWORD`, the demo password. The password is already shown in the same dialog.
- **Section bar removed (item 6).**
  - The sticky bar under the case header goes: the section menu, the reference, the name and the status. The header already shows the last three.
  - The "Next action" panel still links to the sections.
- **Pipeline as a stepper (item 7).**
  - A circle per stage with its label underneath, joined by lines, in the console's tokens only.
  - Done: a filled ink circle with a check. Current: a gold ring with the step number. Upcoming: an outline. Skipped: dashed. Stopped and failed: red, with their icons.
- **Confirm wording sweep (Nathalia approved).** Every dialog for an action that cannot be undone says so:
  - approve or decline the loan;
  - the recommendation;
  - accept or decline the offer;
  - prepare and approve the booking.

  Retries keep saying they are safe to repeat.
- **History rows (Nathalia approved).**
  - Each row leads with the plain-language action.
  - The recorded action code stays, as small grey text instead of a bold pill.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `staff-console`:
  - the next-action requirement drops "with a section menu" and gains the U4 no-menu scenario;
  - the pipeline requirement describes the stepper;
  - the B6 history scenario keeps the code as secondary text;
  - new requirement "Labels inside figure tiles wrap" (D7, U4);
  - new requirement "Final actions say they are final" (U1).
- `referral-approval`:
  - "Console review actions are confirmed" describes the choice cards and the final-decision wording;
  - its U1 and V4 scenarios name the new controls.
- `loan-booking`:
  - "Console booking actions show the checklist and are confirmed" describes the booking check's choice cards;
  - the U1 approve scenario names the choice.
- `staff-auth`: the R1 demo-accounts scenario adds that choosing an account fills in the username and the demo password.

## Impact

- **Code**: `apps/backoffice` only.
  - `src/app/cases/[id]/`: `approval-actions`, `booking-section`, `offer-section`, `decision-section`, `loan-account-section`, `case-detail`, `recommendation-form`.
  - `src/app/sign-in/`.
  - `src/components/ui/`: `stepper`, `pill`, the new `stat-grid`; `section-nav` is deleted.
  - The new `src/components/history-entry.tsx`.
- **Docs**:
  - `docs/acceptance-criteria.md`: U4;
  - `docs/assumptions.md`: A-81, A-82 and A-61;
  - `docs/design-notes.md`, only where it names the section menu or the sign-in heading.

  Each doc edit lands in the same task group as its behaviour.
- **No change** to `apps/api`, `packages/contracts`, migrations or seeds. `git diff --stat main -- apps/api packages` stays empty.
- **No new dependency and no new colour**: `tokens.test.ts` still passes.
- **Tests that change with the behaviour, none weakened.** Every negative check that named the old buttons now names the new buttons and also asserts no decision radio (tasks 3.3, 3.4):
  - `referral-section.test.tsx`: U1 approve, U1 decline, V3 decline, V4.
  - `booking-section.test.tsx`: U1 approve booking, the reject tests, and U1 the maker sees no approve button.
  - `case-page.test.tsx`: V4, R5, R4 a viewer without an action, and R4 the testing account's case page.
  - `display.test.tsx`: the stepper's exact per-step text, now with the step number on current and upcoming steps. It is still compared with `toEqual`.
  - `sign-in-demo.test.tsx`: R1 now expects the password filled in.
  - `interactive.test.tsx`: the SectionNav test goes with the component.

  Each edit is named in the commit that makes it.
- **ADR rules relied on:**
  - ADR-002 R8: the UI only hides; the API refuses.
  - ADR-001 R1 and R5: money is shown from integer centavos with `formatPesos`, and the UI does no money arithmetic.
  - ADR-005 R5: simulated data stays labelled.

## Out of scope

- The suggestions that need the API: under-21 applicants, the notification bell, the audit log page and the monthly installment. They follow in change `add-audit-log-and-alerts`, which needs an API deploy first.
- Item 4: the document has none (to confirm with Nathalia).
- Dark mode, and any page outside the case page and the sign-in page beyond the overflow sweep.

## Assumptions (to record in docs/assumptions.md)

- **A-81**: choosing a demo account on the sign-in page fills in its username and the demo password. The password is already shown on the same page (A-16), so filling it in exposes nothing new. It saves a copy and paste on the deployed demo. Nathalia asked for it.
- **A-61** (updated): the case page keeps every section rendered, without a section menu. The header carries the reference, name and status, and the "Next action" panel links to the section holding the controls. Nathalia removed the menu.
- **A-82**: final decisions (approve or decline a loan, approve a booking) are made by choosing a card and pressing one button. Nothing is pre-chosen except when only one choice is allowed. The dialog says the decision is final. Nathalia chose the cards over side-by-side panels.

## Review fixes and decisions during apply (2026-11-30)

From the Chrome walk (Nathalia) and the fresh-session spec review and code review; recorded in design.md
("Decisions made during apply") and tasks group 8:
- the sign-in heading names the app ("Sign in to Lending Ops");
- the synthetic badge sits beside the applicant's name;
- the stepper ring is no longer clipped, and its row is keyboard-scrollable;
- compact fact tiles top-align their values;
- the loan account adds a Tenor tile;
- Knockout rules and Providers stack until `xl`;
- grey secondary text meets contrast;
- a blocked approver can never see Approve again;
- three more tests (switching keeps the reasons; approve-booking and retry wording).

Nathalia asked for a collapsible sidebar during the walk, then withdrew it. It is not in this change.

