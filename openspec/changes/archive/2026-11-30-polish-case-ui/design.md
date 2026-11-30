# Design: polish-case-ui

## Context

The console is Next.js 16, React 19 and Tailwind v4. The only colours are the tokens in
`apps/backoffice/src/app/globals.css`, and `tokens.test.ts` fails on any other. Case actions go through:
- `ActionButton` (`app/cases/[id]/action-button.tsx`), which opens `ConfirmDialog` and then posts through the `/api` proxy;
- or, for the recommendation, the form's own `ConfirmDialog`.

The API enforces every rule. This change does not touch it.

Current state, read before designing:
- **Approver's decision.** `approval-actions.tsx` stacks:
  - an Approve `ActionButton`;
  - a reason-code `Select` and reason `Textarea` (RHF + Zod);
  - a Decline `ActionButton`.

  Both buttons already confirm. Approve's text does not say it is final.
- **Booking check.** `booking-section.tsx` stacks the same way: Approve booking, the reason, Reject booking.
- **Offer figures.** `offer-section.tsx` puts them in a `grid-cols-2 sm:grid-cols-4` of tiles. A label that wraps ("TOTAL REPAYABLE") pushes its value down.
- **Decision facts.** `decision-section.tsx` puts the outcome in a `grid-cols-2 md:grid-cols-4` `<dl>`. `Pill` is `whitespace-nowrap`, so at `lg`, with the 340px side panel, "Referred for review" overflows.
- **Sticky bar.** `case-detail.tsx` has a sticky bar with `SectionNav`, the reference, name and status. The side panel sticks at `lg:top-36` to clear it.
- **Stepper.** `components/ui/stepper.tsx` draws pills. `lib/pipeline.ts` derives the states and is correct.
- **Sign-in.** `sign-in-panel.tsx` deliberately fills only the username. The password is shown in the dialog.
- **History.** The card in `case-detail.tsx` renders `Timeline` rows, with the action code in a bold mono `Pill`.

## Goals / Non-Goals

**Goals:** Nathalia's items 1, 2, 3, 5, 6 and 7, the same fixes where the same pattern appears, the
final-action wording, and quieter history rows. All existing behaviour checks stay, under the same AC IDs.

**Non-goals:** any API change, new colours, new dependencies, and the suggestions that need the API
(change `add-audit-log-and-alerts`).

## Decisions

### D1. The approver's decision: `RadioCard` choices plus one `ActionButton`

`approval-actions.tsx` renders:
- a `<fieldset>` with the legend "Your decision";
- a two-column grid of `RadioCard`s (`components/ui/field.tsx`, the ones the recommendation form uses):
  - **Approve**: its description is the recommendation's terms;
  - **Decline**: its description is "Needs a reason code and a reason".

The choice is local state, `'APPROVE' | 'DECLINE' | null`, and starts as `null`. When `block` is set,
Approve is not rendered, the callout stays, and the state starts as `'DECLINE'`.

Below the cards:
- `null`: no button. A hint reads "Choose approve or decline."
- `'APPROVE'`: an `ActionButton` with `label="Approve loan"`, `action="referral/approval"`.
- `'DECLINE'`: the existing reason-code `Select` and "Reason for declining" `Textarea`, then an `ActionButton` with `label="Decline loan"`, `variant="danger"`, `disabled={!ready}`.

The decline form keeps its RHF state while the choice changes, so switching back and forth loses nothing.

Rendering only the chosen button keeps one obvious action and one dialog.

*Alternative considered*: side-by-side panels, each with its own button. Nathalia chose cards, which also match
the recommendation form directly above.

### D2. The booking check uses the same pattern

The `PENDING_BOOKING_CHECK` block for a non-maker gets:
- `RadioCard`s **Approve** ("Book the loan in the core and disburse the principal") and **Reject** ("Send it back to Signed with a reason");
- then `ActionButton` "Approve booking" (its `succeedsWith` and `failures` unchanged) or the reason `Textarea` and "Reject booking".

There's no shared component. The two blocks differ in their fields and outcome checks, and a wrapper for two call
sites would hide more than it saves.

### D3. Confirm wording: one sentence per final action

Each final action's `ActionButton` `description`, or the recommendation's `ConfirmDialog` body, gets a final sentence:

| Action | Sentence |
|---|---|
| Approve loan, Decline loan | **"This decision is final and cannot be edited."** The approve text names the terms; the decline text quotes the chosen reason label and the reason. |
| Recommendation | "You cannot change it after sending." |
| Accept offer and e-sign, Decline offer | "This cannot be undone." |
| Prepare booking | "You cannot change the checklist after sending." |
| Approve booking | Already says "This cannot be undone." |
| Reject booking | "The case goes back to Signed, and the booking can be prepared again." |
| Retries | Unchanged ("never twice"). |

`ConfirmDialog` itself is unchanged: Cancel keeps the focus, and Escape sends nothing.

### D4. `StatGrid` for figure tiles, and `Pill` gets `wrap`

New `components/ui/stat-grid.tsx`:
```tsx
<StatGrid items={[{ label, value, sub? }]} />
```
- It renders a `<dl>` with `grid-cols-2 xl:grid-cols-4 gap-3`.
- Each tile is a `flex flex-col justify-between` card with the label (`dt`) at the top and the value (`dd`) at the bottom, so values line up when a label wraps.
- The value is `font-display tabular-nums whitespace-nowrap` for text and money. A node value (a pill) can wrap.
- `sub` is an optional small line under the value.

`Pill` gains `wrap?: boolean`: `whitespace-normal max-w-full text-left` instead of `whitespace-nowrap`. Only figure tiles pass it.

Used by:
- **offer**: Amount, Tenor, Interest, Total repayable; the Rate row stays under it;
- **decision**: Outcome (`OutcomePill wrap`), Debt-to-income, Decided, Versions;
- **loan account**: Principal, Interest, Total repayable. The rest of `Facts` stays: account number, booked on, rate, disbursement.

`xl` (1280px) is where the main column clears about 700px next to the side panel, so four tiles fit with money values on
one line. Below `xl` it shows two by two.

`OutcomePill` passes `wrap` through.

### D5. Sign-in heading and demo password

- `sign-in-view.tsx`: the `<h1>` reads "Sign in to Lending Ops", built from `APP_NAME` so it follows the brand (Nathalia, during apply). It and the subtitle are `text-center`, and so is the narrow-screen brand row.
- `sign-in-panel.tsx`: `prefill` becomes `{ username, password?, nonce }`. Choosing an account passes `password: demoPassword` (the prop the page already has from `DEMO_PASSWORD`).
- `sign-in-form.tsx`: `setValue('password', prefill.password)` when it is present.
- The dialog's copy changes to "Choose an account to fill in its username and the demo password".
- Without `DEMO_PASSWORD`, nothing but the username is filled, as today.

Security (A-81): the value is already rendered in the dialog to anyone who opens the page, so filling the field reveals
nothing new. It is never sent anywhere but the sign-in POST the user makes. `autoComplete` attributes are unchanged.

### D6. Remove the sticky section bar and `SectionNav`

`case-detail.tsx`:
- drops the sticky `<div>` and the `sections` array;
- the side panel's `lg:top-36` becomes `lg:top-20` (below the 64px top bar), and its `max-h` follows.

`components/ui/section-nav.tsx` has no other user (`grep`), so it is deleted with its test in `interactive.test.tsx`.

The cards keep their `id`s, so the Next action links (`#referral`, `#booking`, …) and deep links still scroll. Cards get
`scroll-mt-20` so the top bar does not cover the title.

### D7. Stepper: circles, a connecting line, labels below

`components/ui/stepper.tsx` keeps its props and its outer `<ol data-testid="pipeline" aria-label>`. Each `<li>` keeps
`data-state`, `aria-current="step"` for the current stage, and the `sr-only` ": <state>" text, so `pipeline.test.ts`,
`display.test.tsx` and `case-page.test.tsx` keep their selectors.

Layout:
- `<li>` is `flex-1 flex flex-col items-center`. The 28px circle sits on a 2px line drawn by the `<li>`'s `before:` pseudo-element, from the previous step's centre to this one.
- The line is `bg-ink-800` when this step is done, current, stopped or failed, and `bg-slate-200` otherwise.
- The label is underneath, `text-[11.5px]`, centred, and may wrap to two lines.

States, all tokens:

| State | Circle |
|---|---|
| done | `bg-ink-800 text-paper` with a Lucide `Check` |
| current | `bg-paper ring-2 ring-gold-500 text-ink-800`, the step number, a bold label |
| upcoming | `bg-paper ring-1 ring-slate-300 text-slate-500`, the number |
| skipped | `border border-dashed border-slate-300 text-slate-400` with `Minus` (decorative), a `slate-500` label |
| stopped | `bg-red-050 text-red-700 ring-1 ring-red-100` with `CircleSlash` |
| failed | the same as stopped, with `TriangleExclamationPoint` |

The step number is real text in the circle, `aria-hidden` (the list order already gives the position). Only current
and upcoming steps show it; the other states show their icon. Each `<li>`'s `textContent` therefore changes from, for
example, "Offer & signature: current stage" to "5Offer & signature: current stage". The `display.test.tsx` stepper test
pins the new exact strings with `toEqual` (task 5.4), so nothing is loosened.

Below `sm` the `<ol>` scrolls sideways (`overflow-x-auto`, `min-w-[72px]` per step), so labels never squash.

### D8. History rows lead with the plain label; the code becomes secondary

New `components/history-entry.tsx` exports `historyTimelineItem(h)`. It returns the `Timeline` item the case page
builds today:
- **title**: `historyActionLabel`;
- **meta**: avatar, actor, role and time;
- **detail**: from → to, then the action code as `font-mono text-[10.5px] text-slate-400` text instead of a `Pill`.

`case-detail.tsx` maps `c.history` through it. Change B reuses it.

B6 still holds, because the code is still shown. The A3 page test reads the rows by `data-testid="history-row"`, which is unchanged.

## Risks / Trade-offs

- **The approve flow takes two clicks before the dialog.** That is intended for a final decision, and the dialog still guards it.
- **Removing the section menu means a long page has no jump list.** The Next action link covers the one jump that matters. This is Nathalia's call (A-61 updated).
- **Demo password fill.** It would be a real leak only if the password weren't already on the page. It is (A-16), and it is a synthetic demo.
- **Visual changes can't be fully proven in jsdom.** Tests pin structure, text and state, and the Chrome walk at 1024px, 1280px and 390px checks the layout (recorded in `verification.md`).

## Migration Plan

Console only: merge, and Vercel builds `main`. No API deploy and no data change. To roll back, revert the merge.

## Open Questions

- Item 4 is missing from Nathalia's document. We'll ask her during the work; it does not block this change.

## Decisions made during apply

Made after the verifier's APPROVE, during the Chrome walk and the reviews. They are wording, placement and layout
fixes, plus the review fixes.

- **Sign-in heading.** "Sign in to Lending Ops", from `APP_NAME`. Nathalia: "Lending Ops" is the app; "Whitebank
  Lending" is the owner.
- **Synthetic badge.** "Synthetic data: demo applicants only" sits beside the applicant's name in the case header
  instead of on a line under it (Nathalia). The badge keeps its test ID, so U3 is unchanged.
- **Stepper.**
  - The row has vertical padding: its sideways scroll was clipping the current step's ring (Nathalia spotted it).
  - The row is focusable, so it can be scrolled by keyboard (code review L4).
  - Skipped labels and upcoming numbers use `slate-500` for contrast (code review M1).
- **Stat tiles.** Two sizes:
  - `lg`, for money: bottom-aligned values, so they line up when a label wraps.
  - `sm`, for facts such as dates and versions: values start on the same line, so a two-line date does not push the
    neighbouring values down.
- **The loan account has four tiles.** Principal, Interest, Total repayable and Tenor. The rate moves to a "Rate"
  row in the facts list. Tenor makes the tiles read as the offer's do.
- **Knockout rules and Providers stack until `xl`.** Next to the side panel at about 1,090 px, two columns left about
  300 px each and the "Answered" pill ran past its card. This is the same cause as item 5.
- **History code contrast.** `slate-500` instead of `slate-400` (code review M1).
- **Blocked approver.** The shown choice is derived (`block ? 'DECLINE' : picked`), so Approve cannot reappear if
  `block` appears after a refresh (code review L2). The API refuses either way.
- **Not changed, with reasons:**
  - `RadioCard`'s accessible name includes its description (code review L3). The component predates this change and
    the officer's form uses it too. Its names still start with the choice ("Approve …"), so they are announced
    correctly. A change belongs with that component.
  - The current step's gold-500 ring (about 2.8:1 on white). The current step is also marked by its bold label,
    `aria-current="step"` and the sr-only "current stage" text, so the ring is never the only signal, and gold is the
    brand's accent.
  - `history-entry.tsx` stays in `components/` (code review N3), because change `add-audit-log-and-alerts` reuses it
    outside the case page.
  - The A3 and D7 test names on the stepper and the pill (code review spec gap) follow the precedent the verifier
    accepted. U4 covers the layout-only checks.

