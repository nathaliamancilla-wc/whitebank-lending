# Design: refresh-backoffice-ui

## Context

See proposal.md (Why) for the motivation; the requirements are in
`specs/staff-console/spec.md`.

**Current console (`apps/backoffice`)**
- Stack: Next 16 App Router, React 19 and Tailwind v4 (utility classes inline,
  no theme), with react-hook-form and zod for forms and Vitest with Testing
  Library for tests.
- Pages are server components. They read the API through `serverApiFetch`
  and pass plain data to small client islands (forms, `ActionButton`,
  `ConfirmDialog`).
- `StaffShell` (in the `queues`, `cases` and `simulators` layouts) calls
  `/auth/me` and renders `AppHeader`, a header whose navigation appears for
  loan officers only.

**Constraints that shape the design**
- **Tests pin copy, roles and testids.** The existing UI tests pin
  labels, button names, `data-testid`s, the number of `role="alert"`
  elements, the dialog's button order (Cancel before Confirm), and the fact
  that the case page fetches only `/cases/:id` and `/auth/me` and renders the
  same text twice. They keep every assertion. The only edits are the five
  listed in the proposal (Impact), plus the amendment's API test timer
  (D14).
- **Data limits.** The API exposes no SLA, no aggregates, no search and no
  documents. Grade and score are on the case view and on approval-queue items
  only (see the proposal's out-of-scope list).
- **Next 16 conventions.** Next 16 differs from earlier versions. The
  implementer reads `node_modules/next/dist/docs/` (in `apps/backoffice`)
  for layouts, `loading.tsx`, `error.tsx` and `not-found.tsx` before writing
  them.

## Goals / Non-Goals

**Goals**
- One token source, consumed by every component, with a test that keeps
  stray colours out.
- A small in-house component set with no UI framework, so every control
  stays readable and testable with the existing Testing Library setup.
- Restyling existing action components in place, without touching their
  logic, guards or API calls.

**Non-Goals**
- No new API calls, apart from the shell's read of the role's own queue for
  its count.
- No client-side data fetching on pages.
- No dark theme.
- No change to the money formatting rules (`formatPesos` stays the only
  formatter).

## Decisions

### D1. Tokens as a Tailwind v4 `@theme` that replaces the default palette

**Approach.** `globals.css` declares `@theme { --color-*: initial; … }`, then
only the WhiteBank tokens:
- ink 900/800/700/600
- slate 600/500/400/300/200/100/050
- paper, lav, lav-soft
- gold 700/600/500/200/100/050
- green 700/100/050, red 700/500/100/050, blue 700/100/050
- semantic aliases `cloud` (= slate-050), `page`, `card` and `border`

It also declares the radius tokens (`--radius-field` 12px, `--radius-card`
16px), the two ink-tinted shadows, and the font families. The focus ring is
one base rule: `:focus-visible { box-shadow: 0 0 0 4px rgba(216,135,40,.40) }`.

**Why clear the defaults.** Clearing Tailwind's default colours means a
non-token class such as `bg-amber-50` or `text-red-600` produces no CSS at
all.

**The guard.** `src/app/tokens.test.ts` reads every `src/**/*.tsx` and fails
on:
- a hex or `rgb(` literal outside `globals.css`
- a colour utility whose `name-shade` is not a token

This makes "no new colours" enforced, not just reviewed.

**Alternatives.**
- Keeping the default palette and relying on review: drift is likely, so
  rejected.
- CSS modules per component: they lose the inline-utility style the
  codebase already uses.

### D2. Fonts from Fontsource packages, not `next/font/google`

**Approach.** Fonts come from `@fontsource-variable/manrope`,
`@fontsource-variable/bricolage-grotesque` and
`@fontsource-variable/jetbrains-mono`, imported in `layout.tsx`.

**Why.** They are self-hosted from `node_modules`. `next/font/google`
downloads at build time, and the challenge's dev environment may build
without internet.

Tabular figures come from `font-variant-numeric: tabular-nums` on the money
and number utilities (`.num`).

**Alternative.** `next/font/google`: rejected for the build-time network
dependency.

### D3. Icons: `lucide-react`, pinned

**Approach.** One icon set, 2px stroke, and `aria-hidden` unless the icon is
the only content (then it gets an `aria-label`). `lucide-react` is added to
`apps/backoffice` at an exact version published at least two weeks ago.

**Alternatives.**
- Hand-drawn inline SVGs like the prototype: more code to maintain.
- The v.01 kit's 16 glyphs: too few, and the user excluded that kit.

### D4. Component library in `src/components/ui/`

**Approach.** Plain React components styled with token utilities, one file
each, each with a co-located `*.test.tsx` covering its behaviour. Server-safe
components have no `'use client'`; interactive ones do.

| Server-safe | Client |
|---|---|
| Card, StatusPill, OutcomePill, GradeBadge, KpiTile, Callout, EmptyState, Timeline, Stepper, Field | Button (loading state), Select, DataTable, SectionNav, Modal, Drawer, Toast, GettingStarted |

**Select** is the WAI-ARIA "select-only combobox" pattern:
- A button with `role="combobox"`, `aria-expanded`, `aria-controls`,
  `aria-labelledby` (the field's label) and `aria-activedescendant`.
- A `role="listbox"` popup of `role="option"` items.
- Keys: Arrow and Home/End move the active option, Enter or Space chooses,
  Escape closes without changing, and typed letters jump to a match.
- A search box at the top of the list appears only when there are more than
  7 options.
- A hidden `<input type="hidden" name>` carries the value for plain forms.
  Forms using react-hook-form wire it through `Controller`.

**Value contract.** Existing tests read `.value` from the element
`getByLabelText` returns. So the trigger button carries `value={current}`,
and `button.value` returns it. The application form's applicant trigger
stays nested inside its `<label>`, because the test uses `closest('label')`
to find the error and the synthetic label there. `Select` accepts that
layout: the label wraps it and `aria-labelledby` points at the label text.
Both get their own test (task 2.3).

Because the trigger keeps `role="combobox"`, the simulator test's
`getAllByRole('combobox')` count of 5 still holds. The three test edits
replace `fireEvent.change(select, {target: {value}})` with opening the
combobox and clicking `getByRole('option', { name })`.

**Modal** replaces `ConfirmDialog`'s markup with the same props and
behaviour (Escape cancels, focus starts on Cancel), plus a focus trap and a
backdrop click that cancels. The Cancel and Confirm buttons stay the only
buttons in the dialog, in that order. `ConfirmDialog` stays as the exported
name that the call sites use.

**Status tones** come from one pure mapping in `src/lib/status-tone.ts`:
`CaseStatus` or decision outcome → `ok | warn | bad | info`. Pills always
render the existing `statusLabel` text, so tests that read
`case-status` → "Approved" are unchanged.

### D5. Shell: server sidebar data, client sidebar behaviour

**Approach.** `StaffShell` (server) calls `/auth/me`, then, best effort,
`/queues/{landingQueue}`.
- If the queue call fails or throws, there is no count (spec: "the menu
  works when the count cannot be read").
- It builds the role's nav from `src/components/shell/nav-config.ts`, a
  static map from role to groups and items with href, icon and label.
- It renders:
  - `Sidebar` (client): active item from `usePathname()`, the mobile
    drawer, and the count pill
  - `Topbar`: breadcrumbs, then the user's avatar, display name
    (`display-name`), role (`role-label`) and the "Sign out" button. All are
    visible without opening a menu, so `staff-auth`'s "the header shows the
    display name, role and a sign-out control" stays true.
  - `<main>`

**Breadcrumbs.** Each page passes its breadcrumb trail through a small
`PageHeader` component, which renders the title block and breadcrumbs, so
the shell needs no route knowledge. Case pages read the queue from the
role's landing queue: "My work / Referrals / PL-000001".

**Testability.** `AppHeader` is replaced by `Topbar` plus `Sidebar`, so
`landing.test.tsx` renders the new shell parts (declared test edit 4). The
officer links keep their text and hrefs, and other roles still get no
officer links. The test's assertions are unchanged; only the component it
renders changes.

**One sidebar element.** There is one sidebar in the DOM. On narrow screens
CSS moves it off-canvas and the menu button toggles it. There is never a
second copy, so a link query like
`getByRole('link', { name: 'Simulator controls' })` still finds exactly one.

**Alternative.** A client-side fetch for the count: rejected (no client
data fetching, flicker).

### D6. Case page layout: section nav over rendered sections; a Next action pointer

**Approach.** `CaseDetail` composes:
1. `CaseHeader`, sticky, with the existing `case-reference` and
   `case-status` testids.
2. `Stepper`, fed by `pipelineFor(status, hasReferral)`: a pure function
   in `src/lib/pipeline.ts`, unit-tested for all 13 statuses.
3. `SectionNav`: anchors to `#overview`, `#decision`, `#referral`,
   `#offer`, `#booking`, `#loan` and `#history`, keeping only the sections
   present. An `IntersectionObserver` highlights the section in view, and
   it degrades to plain anchors without JavaScript.
4. A two-column grid: on the left, the sections; on the right (sticky at
   1024px and up), the `NextAction` panel and the history `Timeline`.

**The sections stay whole.** `RunDecisionButton` (in the decision section),
`ReferralSection`, `OfferSection` and `BookingSection` keep their read-only
parts *and* their controls, with the same visibility conditions and API
calls. They are restyled only. The page renders exactly the components their
tests render, so no component exists only for a test, and each action keeps
one home.

**What `NextAction` does.** It is a read-only pointer. A pure function,
`nextStepFor(case, viewer)` in `src/lib/next-step.ts`, returns
`{ text, sectionId } | null`. It uses the same conditions the sections use
(creator and status for officers, approver and status, loan operations and
maker for booking). Where the API has already told the UI something, the
text reflects it:
- the approval block from `approvalBlockFor`, e.g. "Above your approval
  authority: you can decline, or leave it for an approver with enough
  authority"
- "Another loan operations user must check this booking" for the maker

The panel shows the text and a "Go to …" link to the section. When there
is no step, it shows "No action for your role at this stage." It is
unit-tested per role and status. Because it never renders a button that
acts, a wrong condition can mislead the viewer but cannot act.

The section holding the viewer's step gets a gold focus outline when the
link is followed.

**Page-level tests.** `case-page.test.tsx` renders the real `CasePage` and
checks:
- V4: Jose above authority sees no Approve button, and Decline is still
  there.
- R5: Marco, the maker, sees no "Approve booking" or "Reject booking".
- R4: Rina on her approved case sees no action button.

**History.** Labels come from `src/lib/history-labels.ts` (action code →
plain text). The code itself still renders, in small mono text, because the
test reads it.

**Time.** All times are absolute in `Asia/Manila`, formatted by one
`formatDateTime` in `src/lib/format.ts`, which replaces the 4 duplicated
`formatTime` functions. This keeps the render-twice determinism test true.

**Alternatives.**
- Moving the controls into the panel: rejected. Each section's tests render
  the section with its controls, so moving them would need a
  wrapper that exists only for tests, or re-pointed tests (verifier run 1).
- Real tabs: rejected by Nathalia (A-61). They hide actions.

### D7. Credit score card and display-only bands

**Approach.** `src/lib/score-bands.ts` exports:
- the scale (450–820)
- the decline/refer/approve cut-offs (600, 700)
- the grade cut-offs

with a header comment naming `apps/api/src/decision/scorecard-v1.ts` and
`ruleset-v1.ts` and the exact version strings the API returns,
`scorecard-v1` and `ruleset-v1`.

The card renders the bands only when `decision.scorecardVersion` and
`rulesetVersion` equal those strings. Otherwise it shows the score and grade
without the bar, so a future scorecard cannot be drawn against stale bands.
The marker's position is `(score − 450) / 370` as a CSS percentage: a
display ratio, not money.

**Labels.** The bar is labelled as *score bands* ("below 600 · 600–699 ·
700 and above"), not as outcomes. A score of 700 or more can still be
referred, e.g. Maria at ₱400,000 scores 726 and is referred under D6. The
outcome comes only from the API's `decision.outcome`, shown in the callout
above the card.

**Alternative.** Adding the bands to the API's decision view: an API change,
out of scope.

### D8. Queues: server pages, client `DataTable`

**Approach.** The server page fetches the queue as today and passes `items`
to a client `QueueTable` per queue. `QueueTable` defines the columns and
chips, and works out the KPIs with pure functions in `src/lib/queue-kpis.ts`
(counts, an integer centavo sum, the oldest waiting time). The functions are
unit-tested.

**What stays the same.** Each row keeps `data-testid="queue-row"` and the
reference link. The bookings queue keeps its three
`<section aria-label="…">` regions, each with a table. The empty queue
renders `EmptyState` with the exact text "No cases in this queue yet".

**Waiting time.** "Waiting" is relative to the server's render time
("3 h", "2 d"), computed once on the server and passed as text.

### D9. Load failures render a page, not a thrown error

**Approach.** For queue and case pages, a non-OK API answer other than
404, 400 or 403 currently throws. Instead, the page reads the problem details
with the existing `src/lib/problem.ts` and renders `LoadFailed`: a plain
message, the request ID, and a link to the role's queue.

`error.tsx` remains the last resort for anything thrown. It shows a generic
message and the Next error `digest` as a reference, never `error.message`.

**No logging.** Neither `error.tsx` nor `LoadFailed` logs the error object or
the problem body to the console (non-negotiable 13). They show only the
digest or the request ID.
`loading.tsx` shows skeleton cards in the page layout.

**Why.** In production, Next replaces a thrown server error's message, so
the request ID would be lost.

### D10. Getting started and toasts

**Getting started.** `GettingStarted` takes role-specific copy from
`src/lib/getting-started.ts`. It stores dismissal under
`wb.gettingStarted.<role>.dismissed` in `localStorage`, with every read and
write wrapped in try/catch. When storage throws, the card still renders and
dismissal lasts for the visit.

**Toasts.** A provider in the shell. `ActionButton`, `RunDecisionButton` and
the form submit handlers call `toast.success(...)` after a 2xx, before
`router.refresh()`. Outside a provider (in a component test), `useToast`
returns a no-op, so existing tests need no wrapper.
Toasts use `role="status"`, not `alert`, so tests counting alerts are
unaffected.

## Risks / Trade-offs

- **[A test pins a structure the restyle moves]** → Each screen's existing
  tests run after that screen is done, and a failing one is fixed by
  restoring the pinned copy or structure, never by editing the assertion. The
  only test edits allowed are the six in proposal.md (Impact): three select
  interactions, the landing render target, the Run decision Confirm click,
  and the amendment's provider-gateway timer (D14).
- **[Next action text disagrees with the section's real controls]** →
  `nextStepFor` reuses the sections' conditions and `approvalBlockFor`. The
  page-level V4, R5 and R4 tests render the real page. The panel cannot act.
- **[The custom Select is harder to get right than a native one]** → It
  follows the WAI-ARIA pattern exactly, with its own keyboard test
  (spec: "Choice lists are usable by keyboard"), plus a manual screen-reader
  label check in the browser.
- **[Score bands drift from the API]** → One file, a version check before
  drawing (D7), and A-60 recorded.
- **[Queue count makes one more API call per page]** → It is read-only and
  on an allowed route, its failure is ignored, and it is cheap at MVP data
  sizes.
- **[Sticky header plus sticky right column on small screens]** → Below
  1024px the right column stacks under the header (Next action first) and is
  not sticky. This is checked at 390px.
- **[Time pressure (deadline 1 Dec)]** → Tasks are ordered so that each
  group leaves a working, committed console: tokens and components, then
  shell, then queues, then case page, then the remaining screens.

## Migration Plan

UI only, no data or API migration. Rollback is reverting the change's
commits. Before the amendment (group 9), `git diff --stat apps/api packages` must be
empty; after it, only the files D13, D14 and D16 name (and their tests)
change under `apps/api`.

## Additions during apply

Requested by Nathalia while the change was being built; presentation only,
no spec behaviour changes:

- **Initials avatars** (`components/ui/avatar.tsx`) for people: the top bar,
  queue and My applications applicant cells, the case header and each
  history entry. Decorative (`aria-hidden`); the name is always beside it.
- **Fluid width**: the content area fills wide screens (no 1280px cap); the
  case page's right column widens at 2xl.
- **Prototype brand**: the Whitebank mark and the app name "Lending Ops /
  Whitebank Lending" from the prototype, in the sidebar, the sign-in page
  and the page title.


## Amendment before review (2026-11-29)

### D11. One "Page not found" page at the app root

`src/app/not-found.tsx` is the single not-found page for every unknown
address. It is self-contained (no session needed, no API call): the brand
mark, "Page not found", one sentence, and a "Back to my work" link to `/`.
`/` already sends a signed-in user to their own queue, and the proxy sends a
visitor without a session to sign-in before any page renders, so the link is
right for everyone.

`/queues/<unknown>` already calls `notFound()` before the page fetches
anything, so the API is never asked for an unknown queue. With no
`not-found.tsx` under `queues/`, Next shows the root page. The queues layout
(`StaffShell`) still reads `/auth/me` and the user's own queue count, as on
every queue page; if that read fails, the existing error boundary shows, as
for any queue page. The page itself needs no session, so `/foo` never
depends on one. The case route keeps its own "Case not
found" page (the API's 404 for a case that does not exist or is not visible).

Alternative rejected: a not-found page inside the shell for every segment.
It would need the session in each, and a missing page would trigger a
`/auth/me` call.

### D12. No global synthetic-data note

The sidebar line "Synthetic data only. External services are simulated." and
the top bar's "Demo · synthetic data" tag are removed (Nathalia). No spec or test names it. U3 (ADR-005 R5) is met where
simulated data appears, each with its own tested label: the applicant picker
and case header ("Synthetic data: demo applicants only"), the "Simulated
borrower action" panel, the loan account and disbursement, and the Simulator
controls page (A-64).

### D13. A deliberate 503 logs a warn line; error lines drop the message

`ProblemDetailsFilter.log` today logs every status of 500 or above at error
level with a stack. The e-signature outage (`ServiceUnavailableException`,
already logged at warn with the case ID by `OffersService`) is expected, so
an error-level stack trace is noise that hides real faults (PR #4 known
issue 7).

The rule becomes narrow: an `HttpException` with status 503 is deliberate
and the filter logs one warn line (the same fields as a refusal line:
request ID, method, route pattern, status, user ID), with no message and no
stack. Every other 5xx, including an `InternalServerErrorException` thrown
for a real fault, keeps the error line with its stack. The e-signature is
the only 503 today. An e-signature outage therefore leaves two warn lines:
`OffersService`'s (case ID, reason) and the filter's (route, user).

The error line also stops printing the error's message: it logs the
error's name and `stackWithoutMessage` (the stack minus its first
"Name: message" line), as `CasesService` already does for a failed
decision. A driver message can quote input values, and the requirement
promises no personal data in either line. The helper moves to
`apps/api/src/common/stack.ts` so `common/` does not import from `cases/`.
The response body does not change.

### D14. Spec housekeeping from earlier slices

- `case-lifecycle` "View a case with its history" is restated with the
  referral part (defined in `referral-approval`, "A referred case shows what
  the officer needs"), worded shorter so strict validation's length limit
  is met. The API already returns `referral` (or `null`); V1 tests in
  `referral-approval.e2e-spec.ts` already cover it, so no test is added.
- The `work-queues` Purpose is edited in `openspec/specs/work-queues/spec.md`
  directly, since the archive sync keeps an existing Purpose.
- `provider-gateway.spec.ts` "X1: a provider that ignores the abort still
  times out" clears its 1.5 s fallback timer after the race; the
  assertions are unchanged.

## Review fixes (2026-11-29)

### D15. Confirmations follow the case the API returns

Booking approval, booking retry and disbursement retry answer 200 with the
case view even when the simulated core or the disbursement failed: the case
is then `BOOKING_FAILED` or `DISBURSEMENT_FAILED` (domain §10, X2), which
is a recorded outcome, not an HTTP error. The console must not report
success for it (non-negotiable 1: the UI reflects the API).

`postCaseAction` returns `{ status }` read from the response body (or
`null` if the body has none) instead of `null`; on failure it still returns
the message. `ActionButton` gains `succeedsWith?: CaseStatus[]` (an
allow-list: the outcome the action promises) and `failures?:
Partial<Record<CaseStatus, string>>` (the error for each known other
status). With `succeedsWith` set, success shows only for those statuses;
any other status, or none, shows its `failures` message or a generic "The
action was recorded, but the case did not reach the expected outcome.
Check its status." Without `succeedsWith` (every other action), behaviour
is unchanged. (Changed after the re-review from a deny-list, so a status
nobody listed can never be reported as success.) The page refreshes either way,
so the status pill, the Exceptions stage and the retry button appear.

Messages: approval or booking retry ending `BOOKING_FAILED`: "The core did
not book the loan. It is in Exceptions: retry the booking."; ending
`DISBURSEMENT_FAILED`: "The loan is booked, but the disbursement failed.
Retry the disbursement."; disbursement retry ending `DISBURSEMENT_FAILED`:
"The disbursement failed again. Retry the disbursement.". The success texts
become precise: booking retry "Booking retried: the loan is booked and
disbursed.", disbursement retry "Disbursement retried: the loan is
disbursed.". A returned `BOOKED` (the disbursement has not finished, e.g. a
concurrent request holds it) is not success either: "The loan is booked,
but the disbursement has not finished. Check Exceptions and retry the
disbursement if needed.".

### D16. Stack lines only

`stackWithoutMessage` drops the first line of `stack`, which assumes a
one-line message. A message with newlines (a driver's `DETAIL:` line) would
leak its later lines. It now keeps only lines matching `^\s+at `, which V8
uses for every frame. Callers are unchanged.

### D17. The decision card's tag comes from the decision

The tag reads "Automated · <rulesetVersion> · <scorecardVersion>" from the
decision view (ADR-004: the stored versions are the record), instead of the
literal "Automated, rule set v1".

### D18. Load failures on every console page

My applications, New application and Simulator controls threw on a non-OK
answer, so production showed only Next's digest. They render
`LoadFailed` with `requestIdFrom(res)` like the queue and case pages
(design D9); 403 keeps its redirect (A-63). The staff-console requirement
"Loading and failures are shown plainly" is widened from "a queue or case
page" to every console page.

### D19. Tests that check the real thing

The colour test also scans `.ts` (non-test) files, since `lib/status-tone.ts`
and `nav-config.ts` hold classes. A new R1 breadcrumb check runs on the real
case page (the `shell.test.tsx` R1 test stays), and the B6 test also checks
the time; the unknown-queue test renders the root not-found
page after `notFound()`; the New application 403 test gets the AC ID of its
new scenario.

