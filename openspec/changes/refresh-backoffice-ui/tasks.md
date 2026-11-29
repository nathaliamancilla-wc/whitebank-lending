# Tasks: refresh-backoffice-ui

## Ground rules

**Scope.** Groups 1–8: all work is in `apps/backoffice`, plus docs, and
`git diff --stat main -- apps/api packages` stays empty. Group 9 (the
amendment) also touches `apps/api/src/common/` (log level, design D13),
`apps/api/src/cases/cases.service.ts` (the shared stack helper moves to
`common/`) and one API unit test (timer, design D14); `packages` stays
untouched.
- After every group, run `pnpm --filter @whitebank/backoffice test`,
  `typecheck` and `lint`, all green (group 9 also runs the API's).

**Existing tests.** Existing tests keep every assertion. Exactly six
edits are allowed (proposal.md, Impact), each named in the commit that makes
it:
- the select interactions in `simulator-controls.test.tsx` (6.3),
  `referral-section.test.tsx` (6.2) and `application-form.test.tsx` (6.1)
- the render target in `landing.test.tsx` (3.2)
- the Confirm click in `case-detail.test.tsx` (5.3)
- clearing the fallback timer in `apps/api/src/decision/provider-gateway.spec.ts` (9.4)

**Docs.** Docs change in the same group as the behaviour they describe
(AGENTS.md working process, step 6).

**Next 16.** Read the relevant guide in
`apps/backoffice/node_modules/next/dist/docs/` before writing a layout,
`loading.tsx`, `error.tsx` or `not-found.tsx`.

**Visual check.** After each screen group:
- Run the API and console.
- Screenshot at 1440px and 390px in Chrome.
- Compare with the prototype and tokens.
- Fix gaps before moving on.

## 1. Tokens, fonts, icons and presentation helpers

- [x] 1.1 Add the dependencies to `apps/backoffice`:
  - `lucide-react`
  - `@fontsource-variable/manrope`
  - `@fontsource-variable/bricolage-grotesque`
  - `@fontsource-variable/jetbrains-mono`

  Each at an exact version published at least two weeks ago.

  Verify: `pnpm install` and the backoffice build succeed.
- [x] 1.2 Rewrite `src/app/globals.css` (design D1):
  - `@theme` with `--color-*: initial`, then the token colours, radii,
    shadows and font families.
  - Base styles: cloud body background, ink text, Manrope, the 4px gold
    `:focus-visible` ring, the `.num` tabular figures, and
    `prefers-reduced-motion`.

  Import the fonts in `src/app/layout.tsx` (D2). Record A-58 (tokens chosen
  over design system v.01) in `docs/assumptions.md`.

  Verify: the sign-in page renders in Manrope on a cloud background.
- [x] 1.3 Add `src/app/tokens.test.ts` (D1). It fails on hex or `rgb(`
  literals in `src/**/*.tsx` and on colour utilities that are not tokens.

  Verify: run against all of `src/`, it fails on today's pages (e.g.
  `bg-amber-50`). Until groups 3–7 finish, it skips a list of files not yet
  migrated, which shrinks with each group, so every new file is checked
  from the start. Task 8.1 removes the list.
- [x] 1.4 Add the pure helpers in `src/lib/`, each with unit tests passing:
  - `status-tone.ts`: all 13 statuses and 3 outcomes map to a tone.
  - `pipeline.ts`: `pipelineFor` for all 13 statuses, with and without a
    referral.
  - `history-labels.ts`: every action code in `cases.ts` has a non-empty
    label that is not the code.
  - `format.ts`: `formatDateTime` in `Asia/Manila` (deterministic), and
    `formatWaiting`.
  - `score-bands.ts`: draws only for `scorecard-v1` / `ruleset-v1`.
  - `queue-kpis.ts`: integer sums only.
  - `getting-started.ts`.
  - `next-step.ts` (`nextStepFor`), one test per role and status:
    - the creator officer on SUBMITTED, REFERRED and APPROVED
    - an approver on PENDING_APPROVAL, both within and above authority
      (using `approvalBlockFor`)
    - loan operations as maker, as checker, and on BOOKING_FAILED and
      DISBURSEMENT_FAILED
    - anyone else → null

  Replace the four duplicated `formatTime` functions with `formatDateTime`.
  Record A-60 (display-only score bands) in `docs/assumptions.md`.

  Verify: the existing tests still pass.

## 2. Component library (`src/components/ui/`)

- [x] 2.1 Add the display components, each with a `*.test.tsx`:
  - `Card`, `StatusPill`, `OutcomePill`, `GradeBadge`, `KpiTile`
  - `Callout`, `EmptyState`, `Timeline`, `Stepper`, `Field`
  - `Money` / `Ref` / `DateTime`

  The tests cover: the label always rendered as text (not colour only),
  tones per status, the null grade as "—", and the stepper's
  done/current/skipped/stopped/failed states exposed as text for assistive
  technology.
- [x] 2.2 Add `Button` (primary/secondary/ghost/danger, sm/md/lg, loading),
  `Input`, `MoneyInput` (₱ prefix), `Textarea`, and styled native `Radio`
  and `Checkbox`.

  Verify: tests for the variants, the disabled state, and loading
  disabling the click.

  Add `src/components/ui/` to `AGENTS.md`'s "Where to edit" table.
- [x] 2.3 Add `Select` (design D4: select-only combobox, keyboard model,
  search above 7 options, hidden input, `Controller`-ready, value contract).
  Tests:
  - opens by click and by keyboard
  - arrows and Home/End move
  - Enter chooses
  - Escape closes unchanged
  - type-ahead
  - `aria-expanded`, `aria-activedescendant`
  - `getByLabelText(label).value` equals the current value, and follows a
    change
  - nested inside a `<label>`: `getByLabelText` finds it and
    `closest('label')` is that label
- [x] 2.4 Add `DataTable`: typed columns, sortable headers with
  `aria-sort`, filter chips, text filter, row hover and Enter-to-open,
  passed-through row testids, an empty slot, and a loading skeleton. Also
  add `SectionNav`, `Drawer` and `Toast` (provider, `role="status"`, and a
  no-op `useToast` outside a provider).

  Verify: tests for sorting, chips, the empty state, the row testid, toast
  rendering and the no-op.
- [x] 2.5 Restyle `ConfirmDialog` onto `Modal`: same props, focus starts on
  Cancel, Escape and backdrop cancel, focus trap, and exactly two buttons
  (Cancel, Confirm) in that order.

  Verify: `confirm-dialog.test.tsx` passes unchanged, plus new tests for the
  backdrop and the focus trap.

## 3. App shell and navigation

- [x] 3.1 Add `src/components/shell/nav-config.ts`: role → groups → items
  (labels, hrefs, Lucide icons) exactly as the spec's R1 scenarios list them.
  Also add:
  - `Sidebar` (client; one DOM element, off-canvas under 860px, per D5):
    active item with the gold left bar, and the count pill
  - `Topbar`: breadcrumbs, then the avatar, `display-name`, `role-label`
    and the "Sign out" button, all visible without a menu
  - `PageHeader`: icon tile, Bricolage title, description, actions,
    breadcrumbs

  Add `src/components/shell/` to `AGENTS.md`'s "Where to edit" table.
- [x] 3.2 Rewrite `StaffShell` (design D5):
  - `/auth/me`, then a best-effort `/queues/{landingQueue}` for the count
    (any failure → no count).
  - The toast provider.
  - Sidebar, top bar and `<main>`.

  Remove `AppHeader`. Declared test edit 4: point `landing.test.tsx` at
  `Topbar` and `Sidebar`, with every assertion unchanged.

  Update A-23 in `docs/assumptions.md` (the officer links are in the
  navigation menu).

  Verify: the landing tests pass.
- [x] 3.3 Scenario tests in `src/components/shell/shell.test.tsx`, all
  passing:
  - `R1: a loan officer sees the officer's work`
  - `R1: an approver sees only the approvals queue`
  - `R1: loan operations sees only the bookings queue`
  - `R4: only loan officers see the application links in the menu`
  - `R1: the officer's referrals item shows one case`
  - `U2: the menu works when the count cannot be read` (the queue fetch
    rejects, and separately answers 500)
  - `R1: a case page shows where the user is` (breadcrumbs and a single
    current item)
  - `U3: simulator controls are under Demo tools`
- [x] 3.4 Add `GettingStarted` with the role copy. Tests:
  - `R1: an approver dismisses getting started` (dismiss, re-render, card
    gone)
  - `U2: getting started without browser storage` (`localStorage` throws;
    the card shows and dismisses for the visit, with no error)
- [x] 3.5 Visual check of the shell for each of the three roles at 1440px
  and 390px (drawer opens and closes, keyboard Tab order, focus ring).

## 4. Work queues

- [x] 4.1 Restyle `queue-view.tsx` (design D8):
  - `PageHeader`, `GettingStarted`, and KPI tiles from `queue-kpis.ts`.
  - Per-queue `QueueTable` columns and chips: referral reason chips;
    approval chips All / Approvable / Not approvable / Decline recommended.
  - Grade badge and score on approvals; the "Above your approval authority"
    flag as a callout in the row.
  - Bookings in three `<section aria-label>` cards.
  - "Waiting" times.
  - `EmptyState` "No cases in this queue yet". `QueueNotAllowed` keeps its
    alert.

  Record A-59 (waiting time, not SLA) in `docs/assumptions.md`.

  Verify: `queue-view.test.tsx` passes unchanged (D4, X2, V4, R1 copy).
- [x] 4.2 Replace the queue page's thrown error with `LoadFailed` (D9). Add
  `loading.tsx` and `error.tsx` under `src/app/queues/`. Neither logs
  anything.

  Verify: a test `U2: a queue that cannot load shows a plain message` (500
  with a request ID → message and ID; no internal text).
- [x] 4.3 Visual check: referrals (Paolo, with Joel referred), approvals
  (Rina and Jose, with Maria ₱400,000 above Jose's authority), bookings
  (Marco, with one failed booking via Simulator controls).

## 5. Case view (loan file)

- [x] 5.1 Add:
  - `CaseHeader` (sticky): applicant, `case-reference`, amount, tenor,
    product `PL v1`, the `case-status` pill, grade badge, created by and
    date
  - `Stepper` from `pipelineFor`
  - `SectionNav` over the sections present
  - `NextAction`: the text from `nextStepFor` and a "Go to …" link, or
    "No action for your role at this stage."
- [x] 5.2 Restructure `case-detail.tsx` (design D6). Left column:
  - the outcome `Callout`
  - the credit score card: score, `GradeBadge`, the band bar per D7
    (labelled as score bands), DTI, versions, decided at
  - rule results as icon rows
  - provider status rows
  - then `ReferralSection`, `OfferSection`, `BookingSection` and the loan
    account, restyled, with their controls in place

  Right column: `NextAction` and the history `Timeline` (plain labels plus
  the action code). The pre-booking checklist stays inside
  `BookingSection`.

  Record A-61 (section nav and the Next action pointer) in
  `docs/assumptions.md`.

  Verify: `case-detail.test.tsx`, `referral-section.test.tsx` (apart from
  its select interaction, task 6.2), `offer-section.test.tsx` and
  `booking-section.test.tsx` pass unchanged.
- [x] 5.3 Add the confirm dialog to `RunDecisionButton` (title, what
  happens, Cancel/Confirm), with a success toast after a 2xx. Add toasts to
  `ActionButton` and the recommendation form's success path.

  Declared test edit 5: `case-detail.test.tsx`'s "Run decision" test clicks
  Confirm after the button, before its unchanged assertions (POST to
  `/api/cases/:id/decision`, then refresh).

  Tests:
  - `U1: run decision asks first` (no fetch until confirm)
  - `U1: cancelling run decision changes nothing` (no fetch)
- [x] 5.4 Replace the case page's thrown errors with `LoadFailed`. Add
  `loading.tsx` and `error.tsx` under `src/app/cases/`. Neither logs
  anything.

  Verify: a test `U2: an unexpected error shows a plain message` (500 with a
  request ID → message, ID and a link to the queue; no internal text).
- [x] 5.5 Scenario tests in `src/app/cases/[id]/case-page.test.tsx`,
  rendering the real `CasePage`, all passing:
  - `D7: a referred case shows its outcome, grade and reasons`
  - `D7: an auto-declined case shows its reasons with the negative tone`
  - `A3: an auto-approved case skips review and approval` (renders twice,
    identical)
  - `B5: a failed booking shows where it stopped`
  - `B5: a declined case shows where it ended`
  - `V1: the officer's next action on a referred case is the
    recommendation`
  - `V4: an approver above authority sees no Approve on the case page`
  - `R5: the booking's maker sees no approval on the case page`
  - `R4: a viewer without an action sees none`
  - `B6: the history reads in plain language`
- [x] 5.6 Visual check: Maria auto-approved (Paolo), Joel referred (Paolo,
  then Rina), a booking maker and checker (Marco, Ella), a failed booking
  and its retry; at 1440px and 390px.

## 6. Forms with the custom Select

- [x] 6.1 New application: card layout, Applicant on `Select` through
  `Controller` (nested in its `<label>`), Amount and income on
  `MoneyInput`, and the product-limits `Callout`. The labels, the synthetic
  label and the error inside the applicant `<label>` stay as they are.

  Declared test edit 3: `application-form.test.tsx` picks the applicant by
  opening the combobox and clicking the option, with assertions unchanged.

  Add `A1: the officer picks an applicant by keyboard` (Arrow, Enter,
  submit → the POST body has that applicant).
- [x] 6.2 Recommendation form: Override reason on `Select`, decision radios
  as styled radio cards, and `Field` errors.

  Declared test edit 2: `referral-section.test.tsx` picks the override
  reason the same way, with assertions unchanged.

  Verify: the existing U1 and V2 form tests pass.
- [x] 6.3 Simulator controls: one card per provider, mode on `Select`
  (trigger `value` = mode), a fault mode pill, and the simulated label kept.

  Declared test edit 1: `simulator-controls.test.tsx` changes modes through
  the combobox, with assertions unchanged (5 comboboxes, `.value` reads).

  Add `X1: escape leaves a simulator mode unchanged` (no PUT sent).
- [x] 6.4 Verify: `grep -rn "<select" apps/backoffice/src` returns nothing,
  and the visual and keyboard check of all three forms passes.

## 7. My applications and sign-in

- [x] 7.1 My applications:
  - `PageHeader`.
  - KPI tiles: Total, Awaiting decision, In review, Approved or booked.
  - A status-mix donut: inline SVG, token colours, legend with counts, and
    a visually hidden table of the same numbers.
  - `DataTable` with status chips.
  - "No applications yet" with no table when empty, and the 403 alert kept.

  Verify: `my-applications.test.tsx` passes unchanged, plus `R4: a hidden
  page is still refused by the API` (an approver's 403 shows the alert and
  no applications).
- [x] 7.2 Sign-in:
  - Split layout: ink brand panel and the form card.
  - Demo accounts as buttons that fill in the username.
  - API status pill.

  Verify: `sign-in.test.tsx` and `page.test.tsx` pass unchanged (texts, the
  single alert, the disabled fieldset, the demo `<section>`).
- [x] 7.3 Visual check of both pages at 1440px and 390px.

## 8. Integration, docs and evidence

- [x] 8.1 Remove the migrated-paths scoping from `tokens.test.ts` so it
  covers all of `src/`.

  Verify: it passes, and `grep` finds no hex literal in any `.tsx`.
- [x] 8.2 Check that `AGENTS.md`'s "Where to edit" rows (added in 2.2 and
  3.1) match the final layout, including the new `src/lib/` helpers.

  Verify: the table reads correctly.
- [x] 8.3 Run `pnpm build && pnpm test` at the root, all green (the API
  tests prove no business change), and check that
  `git diff --stat main -- apps/api packages` is empty.
- [x] 8.4 Manual end-to-end walk of F1 (Maria) and F2 (Joel) through the new
  console, recorded in `verification.md`. Include screenshots at 1440px and
  390px of the queue, case and forms per role, and the keyboard-only path
  through one recommendation.
- [x] 8.5 Add one line to `docs/ai-evidence-log.md` (task, AI output, how it
  was verified).

## 9. Amendment before review (2026-11-29)

- [x] 9.1 Add `src/app/not-found.tsx` (design D11): brand mark, heading
  "Page not found", "The page you asked for does not exist.", and a
  "Back to my work" link to `/`, tokens only.

  Verify: `src/app/not-found.test.tsx` has `U2: an unknown address shows
  the not-found page` (heading, sentence, link to `/`). `queue-page.test.tsx`
  gains `U2: an unknown queue name shows the not-found page` (`notFound()`
  called, and the API is never asked for a queue named `foo`). Manual check of `/foo` and `/queues/foo` in the
  browser.
- [x] 9.2 Remove the sidebar footer "Synthetic data only. External services
  are simulated." and the top bar's "Demo · synthetic data" tag (design D12).

  Verify: `grep -rn "Synthetic data only" apps/backoffice/src` finds
  nothing, and every U3 test passes unchanged.
- [x] 9.3 Deliberate 503 answers log a warn line, and the unexpected-error
  line drops the error message (design D13), in
  `apps/api/src/common/problem-details.filter.ts`. Move `stackWithoutMessage`
  from `cases.service.ts` to `apps/api/src/common/stack.ts` and import it in
  both places.

  Verify: `problem-details.filter.spec.ts` gains `P3: a deliberate 503 is
  logged as a warning without a stack` (checked against the existing
  `forbidden` list) and keeps the existing cases (the plain `Error` still
  logs at error). `loan-offers.e2e-spec.ts` gains
  `P3: an e-signature outage is logged as a warning` (no error call; the
  filter's warn line with the request ID, route pattern `/cases/:id/offer/acceptance` and Paolo's user
  ID; no stack). Add `P3: an unexpected error is still logged as an error`
  to the filter spec (one error call carrying the stack lines, and not the
  error's message).
- [x] 9.4 Spec housekeeping (design D14): edit the `work-queues` Purpose in
  `openspec/specs/work-queues/spec.md` to say each queue lists its role's
  cases; clear the fallback timer in `provider-gateway.spec.ts`.

  Verify: `pnpm exec openspec validate --all --strict` passes, and the
  provider-gateway spec runs with no open-handle or timer warning.
- [x] 9.5 Docs: `docs/assumptions.md` A-64 (no global synthetic footer;
  U3 met by the labels where simulated data appears; Nathalia);
  `docs/domain.md` §11 adds "staff user administration and
  self-registration (staff accounts are seeded; in production IT
  provisions them, with SSO)".

  Verify: both read correctly.
- [x] 9.6 Run `pnpm build && pnpm test` at the root, all green; add the
  amendment to `verification.md` and one line to `docs/ai-evidence-log.md`.

## Workflow follow-up

- `/spec-review`, then `/lending-code-review`, each in a fresh session,
  repeated until clean.
- Archive with `/openspec-archive-change`, and check that
  `openspec/specs/staff-console/` is created and that the
  `loan-applications` and `simulated-providers` requirements are updated.
- PR title: `[refresh-backoffice-ui] Give the staff console a bank
  back-office shell and visual language`.
