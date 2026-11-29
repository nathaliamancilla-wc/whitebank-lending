# Proposal: refresh-backoffice-ui

## Why

The staff console works end to end (F1 and F2 run to Disbursed), but it reads
as a CRUD demo. The page is plain slate and white in the system font, and it
has no navigation for approvers or loan operations. Every status is the same
grey pill. Queues are loose cards. The case page is one long column with the
action the viewer must take buried in it.

First-time users (the Demo Day panel, a new officer) cannot tell where a case
is in the pipeline or what to do next. This change gives the console a
real back-office shell and visual language, using the WhiteBank tokens.

It changes **no business rule, API, database or role check**: every rule stays
enforced in the API exactly as today (ADR-002 R8: the UI only hides what a
role cannot do).

Acceptance criteria this change touches:
- **U1**: "Run decision" gains the confirm dialog every other consequential
  action already has.
- **U2**: errors are understandable on new loading and error screens, and
  field errors are styled.
- **U3**: simulated data stays labelled.
- **R1**: role-scoped navigation lands each role on its queue.

It also keeps every existing console scenario (D4, D7, V1, V4, X2, A3, R4, P1,
U3, R1) passing with its current copy.

## What Changes

- **Design tokens and fonts.**
  - The WhiteBank Base tokens from the brief and the prototype: cloud page,
    white cards, lavender wash, ink, gold accent, and green, red and sapphire
    status colours. They become a Tailwind v4 `@theme` in `globals.css`.
  - Fonts: Manrope (UI and money, tabular figures), Bricolage Grotesque
    (titles, KPI numbers) and JetBrains Mono (references), self-hosted
    from Fontsource packages.
  - Icons: Lucide, as the one icon set.
  - A unit test fails the build if a component uses a colour outside the
    tokens.
- **Component library** in `apps/backoffice/src/components/ui/`:
  - Button, a custom Select (ARIA combobox that replaces all 7 native
    selects), Input, MoneyInput with ₱, Field, StatusPill, OutcomePill,
    GradeBadge, KpiTile.
  - DataTable (sorting, filter chips, empty and loading states), SectionNav,
    Stepper, Card, Drawer, Modal (the confirm dialog, now with a focus trap),
    Toast, EmptyState, Timeline, Callout.
  - Getting started: a dismissible card on each role's home.
- **App shell.**
  - A dark ink sidebar grouped as My work, Applications, Closing & booking
    and Demo tools, showing only what the signed-in role uses.
  - Each nav item has an icon; the role's queue shows its count.
  - A top bar with breadcrumbs and the user menu (name, role, sign out).
  - On narrow screens the sidebar becomes an off-canvas drawer.
- **Work queues.**
  - Each queue gets a page header, four KPI tiles worked out from the
    queue's own items, and a sortable table.
  - Filter chips per queue: reason codes for referrals; approvable, not
    approvable and decline recommended for approvals.
  - Status pills, grade badges where the queue carries a grade, and the time
    each case has been waiting.
  - Bookings keeps its three sections.
- **Case view (loan file).**
  - A sticky header with applicant, reference, amount, tenor, product,
    status and grade.
  - A pipeline stepper.
  - A sticky section nav: Overview, Decision, Referral, Offer, Booking,
    Loan, History.
  - Credit score card. It shows the score, the grade and a band bar for the
    scorecard v1 bands, labelled as the deterministic scorecard, not AI.
  - Rule results as pass, fail and not-evaluated rows.
  - Provider status (already returned by the API, never shown).
  - A "Next action" panel that names the viewer's next step and links to
    the section holding its controls. The controls stay in their sections,
    unchanged.
  - An activity timeline with plain labels.
- **Other screens.**
  - My applications: KPI tiles, a status-mix chart of the officer's own
    cases, and a table.
  - New application, Simulator controls and Sign-in: restyled, with labels
    unchanged.
  - Loading and error screens for the queue and case routes.
- **Run decision** asks for confirmation before it runs (U1).

## Capabilities

### New Capabilities

- `staff-console`: what the console shell and shared presentation guarantee
  to staff. Covers:
  - role-scoped navigation with the queue count, and breadcrumbs
  - status and outcome tones
  - the case header, stepper and next-action card
  - keyboard-usable selects
  - getting-started help
  - loading and error screens, and the "Page not found" page
  - the Run decision confirmation

### Modified Capabilities

- `loan-applications`: the "Console application form" requirement and its
  R4 scenario say the officer's links are in "the header". They are now in
  the navigation menu's Applications group. The behaviour (only loan
  officers see them) is unchanged.
- `platform-health`: the sign-in page shows the API status only when the
  API is unreachable (A-62, decided by Nathalia during apply); AC P1
  reworded to match. The unreachable behaviour is unchanged.
- `case-lifecycle` (amendment): the case-view requirement names the
  referral part the API already returns (referral-approval spec). No behaviour change.
- `api-errors` (amendment): a 503 raised on purpose is logged as a warning
  without a stack trace; error lines carry no error message.
- `simulated-providers`: the U3 console scenario says the controls are
  opened "from the header". They are now opened from the sidebar's Demo tools
  group. The behaviour (labelled simulated, five simulators, mode changes
  reach the API) is unchanged.

## Impact

- **Code**: `apps/backoffice`, plus the amendment's API log level and test
  timer.
  - `src/app/globals.css`, `src/app/layout.tsx`, `src/components/**` (new
    `ui/` and `shell/`).
  - Every page under `src/app/**`.
  - `src/lib/` gains presentation helpers (status tones, history action
    labels, display-only score bands, time formatting).
- **No change** to `packages/contracts`, migrations or seeds. The only
  `apps/api` changes are the amendment's log level, the moved stack helper and test timer (below);
  no endpoint, rule or response changes.
- **Dependencies** (backoffice only): `lucide-react` and three Fontsource
  font packages, self-hosted from `node_modules`, so neither the build nor
  the browser calls Google.
- **Tests**: existing tests keep every assertion, except where Nathalia
  changed the behaviour they pin (7–9 below). These existing tests are
  edited, none weakened:
  1. `simulator-controls.test.tsx` picks a mode by opening the combobox and
     clicking the option, instead of `fireEvent.change`. It still finds five
     comboboxes and reads each one's `.value`.
  2. `referral-section.test.tsx` picks the override reason the same way.
  3. `application-form.test.tsx` picks the applicant the same way.
  4. `landing.test.tsx` renders the new shell parts (`Topbar`, `Sidebar`)
     instead of the removed `AppHeader`.
  5. `case-detail.test.tsx` clicks Confirm after "Run decision", because
     that action now asks first (U1).
  6. `provider-gateway.spec.ts` clears its 1.5 s fallback timer after the
     race (amendment); assertions unchanged.
  7. `sign-in.test.tsx`: P1 "reachable" now expects no status line (A-62,
     Nathalia, during apply); R1 opens the "Demo accounts" dialog first.
  8. `my-applications.test.tsx` (R4 page): a refused role is redirected
     to its own queue instead of shown an alert (A-63, Nathalia).
  9. `application-form.test.tsx` (R4 page): the same redirect for New
     application (A-63); renamed in the review fixes to the AC-ID name of
     its new R4 scenario.
  10. Review fixes: `case-page.test.tsx` B6 and `queue-page.test.tsx`'s
     unknown-queue test gain assertions; none is removed.

  New component and scenario tests are added.
- **ADR rules relied on.**
  - ADR-002 R8: the UI hides actions as a convenience; the API remains the
    control.
  - ADR-005 R5: simulated data is labelled.
  - ADR-001 R1, R5: money is shown from integer centavos through the
    existing `formatPesos`; the UI does no money arithmetic beyond summing
    centavos for a KPI tile.

## Amendment before review (2026-11-29)

Requested by Nathalia after apply, before `/spec-review`:

- **A designed "Page not found" page.** An unknown address (`/foo`, or an
  unknown queue name such as `/queues/foo`) shows a page in the console's
  style with a way back to the user's work, instead of the framework's
  default 404 (staff-console, new requirement; U2).
- **No global synthetic-data note**: neither the sidebar's "Synthetic data
  only" footer nor the top bar's "Demo · synthetic data" tag. U3 stays met
  by the labels where simulated data appears: the applicant picker, the
  simulated borrower panel, the loan account and disbursement, and the
  simulator controls (A-64).
- **Known gaps from PRs #4 and #5** that are small enough to close here:
  - PR #4 known issue 7: an expected e-signature 503 is logged by the
    problem-details filter at error level with a stack trace. A 503 the
    code raises on purpose is logged as one warn line without a stack;
    other errors keep the error line and stack, without the error's
    message (api-errors, new requirement; P3).
  - PR #5 known issue 5: the `case-lifecycle` case-view requirement does
    not list the referral part. It is restated, shorter, so it fits
    strict validation (case-lifecycle, modified).
  - PR #5 known issue 6: the `work-queues` Purpose still says later
    changes fill the queues. The archive keeps an existing Purpose, so the
    main spec's Purpose is edited directly by a task.
  - PR #4/#5 known issue: `provider-gateway.spec.ts` leaves a 1.5 s timer
    running after its race resolves. The test clears it; its assertions
    are unchanged.
- **Docs:** domain.md §11 lists staff user administration and
  self-registration as deferred (accounts are seeded; in production IT
  provisions them, with SSO).

Not in this amendment: letting the officer re-run a decision after a
provider outage (PR #5 known issue 1, A-45). It changes API behaviour and
needs its own change.

## Review fixes (2026-11-29)

From the fresh spec review and code review; Nathalia chose to fix every
finding before archiving:

- **The paperwork matches the test edits** (spec review, blocking): the
  three test changes from A-62 and A-63 are listed above; tasks 7.1 and 7.2
  say what was built; verification.md agrees.
- **Action confirmations match the outcome** (code review 1): booking
  approval and the two retries answer 200 even when the core or the
  disbursement failed. The console shows success only when the returned
  case reached the action's outcome, and otherwise an error naming the
  next step (staff-console, new requirement; X2).
- **Log lines never carry message text** (code review 2): the stack helper
  keeps only `at …` frames, so a message over several lines cannot leak
  (api-errors scenario; P3).
- **The decision card names the stored versions** (code review 4), not a
  hardcoded "rule set v1" (staff-console scenario; D8).
- **Every console page shows the plain "could not be loaded" page** (code
  review 3): My applications, New application and Simulator controls too
  (staff-console requirement widened; U2).
- **Stronger tests and checks**: the colour test covers `.ts` files; the
  case page's breadcrumbs and history time are checked on the real page;
  the unknown-queue test renders the not-found page; New application's 403
  redirect gets its own R4 scenario; an e2e test checks the error line of an
  unexpected 500; the archive step notes the direct `work-queues` Purpose
  edit; the top bar's comment is rewrapped.

## Out of scope

Deferred, with the reason:
- **Reports and decisioning dashboard**: no aggregates API, and analytics is
  deferred in domain.md §11; decided by Nathalia this session.
- **SLA timers and countdowns** (domain.md §11). Queues show how long a case
  has waited instead.
- **Global search**: no search API.
- **Notifications** (deferred in §11).
- **Documents** (§11). The real pre-booking checklist and e-signature
  envelope are shown.
- **Request for information** (§11).
- **Nav groups for Collateral, Collections, Compliance and Configuration**:
  no feature behind them.
- **Saved views; a record drawer on queues.**
- **Dark mode**: the brief defines a light theme only.

## Assumptions (to record in docs/assumptions.md)

- **A-58**: the brief's and prototype's tokens are used. The "Whitebank
  Design System v.01" artifact is a mobile consumer kit (indigo, Poppins)
  and supplies only component behaviour (4px grid, sentence case).
  Chosen by Nathalia.
- **A-59**: queues show the time a case has waited, not an SLA, because
  SLA targets are deferred.
- **A-60**: the case page's score band bar uses display-only cut-offs copied
  from scorecard v1 and rule set v1 into one UI file that names its source.
  The API's decision stays the only authority, and the file changes with
  any new scorecard version.
- **A-61**: the case page uses a sticky section nav over sections that are
  all rendered, instead of tabs that hide content, so no action can be
  hidden from the viewer. Chosen by Nathalia. The "Next action" panel
  points to the section holding the controls instead of moving them, so
  each action keeps its one tested home.
- **A-23** (updated): the officer's "My applications" and "New
  application" links move from the header to the navigation menu.
