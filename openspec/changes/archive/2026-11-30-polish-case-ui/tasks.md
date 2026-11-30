# Tasks: polish-case-ui

## Ground rules

- All work is in `apps/backoffice`, plus docs and this change folder. `git diff --stat main -- apps/api packages`
  stays empty.
- After each group, run these and show the results before the next group:
  - `pnpm --filter @whitebank/backoffice test`
  - `pnpm --filter @whitebank/backoffice typecheck`
  - `pnpm --filter @whitebank/backoffice lint`
- Existing tests keep their assertions except where this change's spec deltas change the pinned behaviour. Each such
  edit is named in its commit and listed in proposal.md (Impact).
- A negative check that named a renamed button now names the new button **and** asserts that no decision radio
  (Approve, Decline, Reject) is present, so it cannot pass vacuously.
- No test is skipped, weakened or deleted to pass. The SectionNav test is deleted with the component (D6).
- No new colours (`tokens.test.ts`), and no new dependencies.
- Docs change in the same group as the behaviour they describe (AGENTS.md rule 6).

## 1. Shared pieces and the new criterion (interfaces first)

- [x] 1.1 `docs/acceptance-criteria.md`: add **U4** "Case figures, labels and the pipeline stay readable at common screen widths" under UX (added by Nathalia in this change).
- [x] 1.2 Add `wrap?: boolean` to `Pill` and pass it through `OutcomePill` and `StatusPill` (D4). Test in `display.test.tsx`: `D7: a wrapping pill may break onto another line` asserts the wrap class is present and `whitespace-nowrap` is absent; a pill without `wrap` keeps `whitespace-nowrap`.
- [x] 1.3 Add `components/ui/stat-grid.tsx` (D4). Test in `display.test.tsx`, `U4: stat tiles keep each value on one line`: each tile's `dd` holding text has `whitespace-nowrap`, and each label comes before its value.
- [x] 1.4 Add `components/history-entry.tsx` with `historyTimelineItem` (D8). The code moves to secondary text.

## 2. Figure tiles (items 2 and 5)

- [x] 2.1 `offer-section.tsx`: Amount, Tenor, Interest and Total repayable through `StatGrid`; the Rate row stays (D4).
- [x] 2.2 `decision-section.tsx`: the Outcome, Debt-to-income, Decided and Versions tiles through `StatGrid`, with `OutcomePill wrap` (D4).
- [x] 2.3 `loan-account-section.tsx`: Principal, Interest and Total repayable through `StatGrid`; the rest stays in `Facts` (D4).
- [x] 2.4 Tests:
  - `D7: a long outcome label stays inside its tile`: the decision's outcome pill sits in a stat tile and carries the wrap class.
  - `U4: offer figures line up`: the offer renders Amount, Tenor, Interest and Total repayable as four stat tiles, label before value.
  - Existing D7, D8 and U3 tests stay green unchanged.

## 3. Approver's decision and booking check (item 1, D1, D2, D3)

- [x] 3.1 `approval-actions.tsx`: `RadioCard` choices, `null` at first; Decline reveals the reasons; one button, "Approve loan" or "Decline loan"; when blocked, only Decline, already chosen, with the callout.
- [x] 3.2 `booking-section.tsx`, "Check this booking": `RadioCard`s Approve and Reject; Reject reveals the reason; one button, "Approve booking" or "Reject booking". `succeedsWith` and `failures` are unchanged.
- [x] 3.3 Update the existing tests (the clicks change, and nothing is loosened):
  - `referral-section.test.tsx`:
    - `U1` approve: choose Approve, then "Approve loan".
    - `U1: declining needs a reason code and a reason…`: choose Decline first; the button is "Decline loan".
    - `V3: decline needs a reason before its dialog sends`: uses "Decline loan".
    - `V4: Jose sees no Approve button above his authority`: no "Approve loan" button **and** no Approve radio; the Decline radio is checked; "Decline loan" is shown.
  - `booking-section.test.tsx`:
    - The U1 approve test and every X2 outcome test: choose Approve, then "Approve booking".
    - The reject tests: choose Reject first.
    - `U1: the maker sees no approve button on their own booking`: also asserts no Approve or Reject radio.
  - `case-page.test.tsx`:
    - `V4`: Jose has no "Approve loan" button and no Approve radio; "Decline loan" appears once the Decline radio (pre-chosen) shows. Rina sees the Approve radio, chooses it, and then sees "Approve loan".
    - `R5`: also asserts no Approve or Reject radio.
    - `R4: a viewer without an action sees none` and `R4: the testing account's case page has no actions`: the name lists use "Approve loan", "Decline loan", "Approve booking" and "Reject booking", and each also asserts no radio named Approve, Decline or Reject.
- [x] 3.4 New tests:
  - `U1: nothing is chosen until the approver chooses`: no radio checked, no reason fields, no "Approve loan" or "Decline loan" button.
  - `U1: rejecting a booking needs a reason`: at first no booking-check radio is checked and neither "Approve booking" nor "Reject booking" is shown; the reason field appears only after choosing Reject; "Reject booking" stays disabled until a reason is written; confirming sends one rejection with it.
- [x] 3.5 `docs/assumptions.md`: add A-82 (final decisions by choice card plus one button; Nathalia chose cards).

## 4. Final-action wording (D3)

- [x] 4.1 Add the final sentence from D3 to each dialog: approve and decline loan, the recommendation, accept and decline offer, prepare booking, reject booking.
- [x] 4.2 Tests, each asserting the sentence in the open dialog. Existing cancel-sends-nothing tests stay green.
  - `U1: the approve dialog says the decision is final`
  - `U1: the decline dialog says the decision is final`
  - `U1: the recommendation dialog says it cannot be changed`
  - `U1: accepting the offer says it cannot be undone`
  - `U1: declining the offer says it cannot be undone`
  - `U1: preparing a booking says the checklist cannot be changed`
  - `U1: rejecting a booking says it can be prepared again`

## 5. Case page layout: section bar and stepper (items 6 and 7)

- [x] 5.1 `case-detail.tsx`: remove the sticky bar, use `historyTimelineItem`, and move the side panel's sticky offset to below the top bar. Cards get `scroll-mt-20` (D6, D8).
- [x] 5.2 Delete `components/ui/section-nav.tsx` and its `interactive.test.tsx` block (D6; the feature is removed).
- [x] 5.3 Rewrite `components/ui/stepper.tsx` (D7). The props, test IDs, `data-state`, `aria-current` and sr-only text are unchanged.
- [x] 5.4 Tests:
  - `display.test.tsx` stepper test, renamed `A3: the stepper numbers the stages and checks the done ones`. `toEqual` stays, and the expected texts for `pipelineFor('APPROVED', false)` become exactly:
    - `Submitted: done`
    - `Decision: done`
    - `Review: skipped`
    - `Approval: skipped`
    - `5Offer & signature: current stage`
    - `6Booking: not reached`
    - `7Disbursed: not reached`

    It also checks: done steps contain an `svg` check icon, `aria-current="step"` is on step 5, and the BOOKING_FAILED case is still `Booking: failed`.
  - `case-page.test.tsx`: `U4: the case page has no section menu` (no navigation named "Loan file sections"; every section id is still rendered; the header shows the reference, applicant and status).
  - `B6: the history reads in plain language` updated: the label comes first, and the code is still shown as text.
  - Existing A3 and B5 pipeline tests stay green unchanged.
- [x] 5.5 Docs: update the A-61 row in `docs/assumptions.md`, and `docs/design-notes.md` where it names the section menu or the stepper.

## 6. Sign-in (item 3, D5)

- [x] 6.1 `sign-in-view.tsx`: heading "Sign in to Lending Ops" (the app name, `APP_NAME`; corrected by Nathalia during apply), centred with its subtitle.
- [x] 6.2 `sign-in-panel.tsx` and `sign-in-form.tsx`: prefill carries the demo password when set; the dialog copy is updated.
- [x] 6.3 Tests:
  - In `sign-in-demo.test.tsx`, the existing `R1: choosing a demo account fills in its username, never the password` changes with the requirement to `R1: choosing a demo account fills in its username and the demo password` (a spec delta, A-81).
  - New in `sign-in-demo.test.tsx`: `R1: without a configured demo password only the username is filled`.
  - `sign-in.test.tsx` `R1: demo accounts are labelled` also checks the heading.
- [x] 6.4 Docs: add A-81 to `docs/assumptions.md`, and update the README or design notes if they quote the old heading.

## 7. Overflow sweep and verification

- [x] 7.1 Run the API and console locally. In Chrome at 1280px and the narrowest widths Chrome allows (a 1024px window gives a 1,087px page; a 390px window gives 590px, Chrome's minimum), check every page for pills or values that overflow:
  - the case page in each status;
  - the three queues;
  - My applications, New application and Simulator controls;
  - sign-in.

  Fix any finding with `Pill wrap`, `StatGrid`, or by stacking a cramped two-column grid until `xl` (the same cause as item 5; amended after spec review), and list each in `verification.md`.
- [x] 7.2 Write `verification.md`: the Chrome walk per item (1, 2, 3, 5, 6, 7), the sweep results, and the test counts.
- [x] 7.3 Run `pnpm build && pnpm test` green from the root, and confirm `git diff --stat main -- apps/api packages` is empty. Add a line to `docs/ai-evidence-log.md`.

## 8. Review fixes (fresh-session spec review and code review)

- [x] 8.1 Spec review, blocking: finish the 7.1 walk (the referrals and approvals queues, My applications, New application, Simulator controls and All cases at 1,087 and 590 px) and record it; amend 7.1 to the widths Chrome allows and the grid-stacking fix.
- [x] 8.2 Code review M1, contrast: the history code, the stepper's skipped label and the upcoming step number use `text-slate-500` (about 5:1) instead of `slate-400` (about 2.8:1). The B6 test asserts the new class.
- [x] 8.3 Code review M2: tests `U1: switching the choice keeps the decline reason` and `U1: switching the check keeps the reject reason`.
- [x] 8.4 Spec review 5: test `U1: approving a booking says it cannot be undone; retries say they are safe to repeat`.
- [x] 8.5 Code review L1, L2, L4: the sign-in prefill state type includes `password`; a blocked approver's choice is derived from `block` (Approve can never reappear after a refresh); the stepper's scroll row is focusable (`tabIndex={0}`).
- [x] 8.6 Spec review 2–4, code review N1: design.md records the decisions made during apply.

