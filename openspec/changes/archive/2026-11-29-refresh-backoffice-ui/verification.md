# Verification: refresh-backoffice-ui

Manual walk for task 8.4, 2026-11-29 (Philippine time), in Chrome at 1440px
(with spot checks at 390px). It ran on Nathalia's running dev servers:
- the console `next dev` on :3000, which serves this branch
- the API `node dist/main` on :4000, which already served slices 1–5

The API has no change in this branch: `git diff main -- apps/api packages` is
empty.

**Demo data.** Synthetic demo cases were created on the dev database through
the console's `/api` proxy:
- PL-000005: Joel Reyes, ₱200,000 / 36 months, referred
- PL-000006: Maria Santos, ₱400,000 / 24 months, recommended "approve as requested"
- PL-000007: Maria Santos, ₱150,000 / 24 months, signed and prepared, then
  booked with `core` set to `outage` to make the booking fail. `core` was set
  back to `none` straight after. All simulators ended as `none`.

Sign-in for each role used the console's `/api/auth/sign-in` with the demo
password shown on the sign-in page. Every other step went through the page,
by mouse or keyboard as noted.

## Shell and queues

| # | Who | Step | Observed |
|---|---|---|---|
| 1 | Paolo Tan | Open the referrals queue | Dark ink sidebar with the Whitebank mark, "Lending Ops / Whitebank Lending"; groups My work, Applications, Demo tools; Referrals current (gold bar) with count 2. Top bar: demo pill, avatar, name, role, Sign out. Breadcrumbs "My work / Referrals"; getting-started card; KPI tiles 2 / ₱350,000.00 / oldest 1 h / 1 provider outage; chips All, Grey zone, Thin file, Bureau unavailable; table with avatars and wait times |
| 2 | Paolo Tan | 390px; open and close the menu | Sidebar becomes an off-canvas drawer over a scrim; Escape closes it; no sideways scroll |
| 3 | Paolo Tan | Tab through the menu | 4px gold focus ring on each link |
| 4 | Jose Santos | Approvals queue | Menu shows Approvals and Simulator controls only. PL-000006: "Approve as requested: ₱400,000.00 for 24 months", grade B badge, score 726, red pill "Above your approval authority"; KPI "Above your authority 1" |
| 5 | Marco Bautista | Bookings queue | Closing & booking / Bookings; three stage cards; Exceptions highlighted with PL-000007 "Booking failed" |
| 6 | Rina Aquino | Open `/cases`, `/cases/new`, `/queues/bookings` by address | Each lands on her approvals queue (the API answered 403; the console sends her to her own queue, A-63) |

## Case view (loan file)

| # | Who | Step | Observed |
|---|---|---|---|
| 7 | Marco Bautista | Open PL-000007 | Header: applicant avatar, "Maria Santos", PL-000007, ₱150,000.00, 24 months, grade A, status "Booking failed". Stepper: Submitted and Decision done; Review and Approval skipped; Offer done; Booking failed. Section menu Overview / Decision / Offer / Booking / History, sticky, follows the scroll. Next action: "The booking failed at the simulated core. Retry it…" |
| 8 | Marco Bautista | Decision section | Callout "Auto-approved."; score card 746 (grade A) with the scorecard v1 bands and marker; outcome, DTI 16.1%, decided, versions; four knockout rules "Pass"; three providers "Answered"; "Simulated provider data" |
| 9 | Marco Bautista | Next action, "Go to the booking", then Retry booking, Confirm | Confirm dialog (Cancel focused); after confirm: toast "Booking retried.", history adds "Loan booked in the core" and "Loan disbursed", Loan section appears, Next action "No action for your role at this stage." |
| 10 | Paolo Tan | Open PL-000005 (Joel) | Review is the current stage; callout "Referred to human review."; 612 (grade C); Next action "Review why it was referred and recommend a decision…" linking to the referral review |
| 11 | Paolo Tan | 390px | Next action comes first, then the sections, history last; no sideways scroll |

## F2 through the new UI

| # | Who | Step | Observed |
|---|---|---|---|
| 12 | Rina Aquino | PL-000006, Approve → dialog "Approve this loan? Approve as requested: ₱400,000.00 for 24 months…" → Approve | Status Approved; "Approved by Rina Aquino"; offer ₱400,000.00 / 24 months / interest ₱134,400.00 / total ₱534,400.00 at 1.4% (grade B) |
| 13 | Paolo Tan | Accept offer and e-sign → Confirm | Status Signed; toast "Offer accepted and e-signed…"; envelope SIM-ENV-… shown |
| 14 | Paolo Tan | **Keyboard only** on PL-000005: focus the first radio, ArrowRight (Counter-offer), Tab, type 120,000, Tab, type 36, Tab, Enter (open Override reason), ArrowDown, Enter ("Thin file: reduce exposure"), Tab, type rationale, Tab, Enter (dialog, Cancel focused), Tab, Enter | Status Pending approval; "Counter-offer: ₱120,000.00 for 36 months, by Paolo Tan"; override reason and rationale recorded; Approval is the current stage; toast "Recommendation sent…" |
| 15 | Marco Bautista | PL-000006: tick the three checklist items, Prepare booking → Confirm | Status Pending booking check; Next action "You prepared this booking. Another loan operations user must check it."; no Approve or Reject button (R5) |
| 16 | Ella Reyes | PL-000006: Approve booking → Confirm | Status Disbursed; toast "Booking approved: the loan is booked and disbursed."; 24 schedule rows; totals ₱400,000.00 + ₱134,400.00 = ₱534,400.00 (B3); every pipeline stage done |

## Other screens

| # | Who | Step | Observed |
|---|---|---|---|
| 17 | Paolo Tan | My applications | KPI tiles, status-mix donut (3 in progress, 4 approved or booked, 0 declined), table with status chips, avatars and created times |
| 18 | Paolo Tan | Simulator controls; open the bureau list; Escape | One card per provider with a Normal pill; the list shows the four modes with descriptions and a gold check on the current one; Escape closes it with no change |
| 19 | anyone | Sign-in page | Split layout: ink brand panel and the form card; no status line while the API is up (A-62); "Demo accounts" opens a dialog with the six accounts, roles, authority and the demo password |

## Automated checks

- `pnpm build && pnpm test` at the root, all green:
  - API: 24 unit suites (106 tests) and 15 e2e suites (235 tests), untouched
  - console: 155 tests at the last run of this walk
  - The existing "worker failed to exit gracefully" Jest warning is the known
    `provider-gateway.spec.ts` timer, not new.
- `pnpm --filter @whitebank/backoffice lint` and `typecheck`: clean.
- `src/app/tokens.test.ts` checks every `.tsx` and finds no colour outside
  the tokens.
- `grep -rn "<select" apps/backoffice/src` finds nothing.

## Test edits (none weakens a test)

**The declared edits that keep every assertion** (proposal Impact 1–5; 6 is
the amendment's API timer). Each changes only how the test drives the page:
- `simulator-controls.test.tsx` and `referral-section.test.tsx`: pick the
  option through the combobox.
- `application-form.test.tsx`: picks the applicant through the combobox.
- `landing.test.tsx`: renders Topbar and Sidebar.
- `case-detail.test.tsx`: clicks Confirm after Run decision.

**Changed because Nathalia changed the behaviour during apply** (proposal
Impact 7–9). Each is noted in the file:
- `sign-in.test.tsx`: P1 reachable now expects no status line (A-62); R1
  opens the "Demo accounts" dialog first.
- `my-applications.test.tsx` and `application-form.test.tsx` (R4 page): a
  refused role is now redirected home instead of shown a message.

## Amendment before review (2026-11-29, tasks 9.1–9.6)

Proposal-verifier: APPROVE, with 7 non-blocking notes, all applied before
code (stale scope wording, 503-only warn rule, error lines drop the message,
the unknown-queue scenario reworded, the case-view wording kept "monthly"
and "none before Approved", citation fixed).

- **Not-found page (9.1).** In Chrome on the dev servers (:3000/:4000),
  signed in (the browser's existing session was Ella Reyes, loan
  operations): `/foo` and `/queues/foo` both show "Page not found" with the
  brand mark, "The page you asked for does not exist." and "Back to my
  work". The link took Ella to `/queues/bookings`, her own queue. No stack
  or framework text.
- **Footer removed (9.2).** The sidebar ends after the menu;
  `grep -rn "Synthetic data only" apps/backoffice/src` finds nothing; every
  U3 test passes unchanged. Nathalia then asked to remove the top bar's
  "Demo · synthetic data" tag as well (A-64); no test named it. The sign-in
  page's demo accounts dialog keeps "Demo only · synthetic data"
  (staff-auth).
- **Log level (9.3).** New tests: filter spec `P3: a deliberate 503 is
  logged as a warning without a stack`, `P3: an unexpected error is still
  logged as an error` (name and stack lines, no message), `a 500 raised on
  purpose still logs at error with its stack`; e2e `P3: an e-signature
  outage is logged as a warning` (no error call; the handler's one warn
  line has the request ID, `/cases/:id/offer/acceptance`, Paolo's user ID,
  no stack, no personal data).
- **Housekeeping (9.4).** `work-queues` Purpose edited;
  `provider-gateway.spec.ts` clears its timer (assertions unchanged);
  `openspec validate --all --strict`: 13 passed.
- **Docs (9.5).** A-64; domain.md §11 defers staff user administration and
  self-registration.
- **Build and tests (9.6).** `pnpm build && pnpm test` green: API 24 unit
  suites (109 tests) and 15 e2e suites (236 tests), console 31 files (157
  tests); no "worker failed to exit" warning any more. `pnpm lint` clean.

## Review round and fixes (2026-11-29, tasks 10.1–10.7)

Fresh subagents ran `/spec-review` (1 blocking: the documents did not list
the A-62/A-63 test edits; 7 non-blocking) and `/lending-code-review` (no
blocking; 5 non-blocking). Nathalia chose to fix every finding. The
amendment (design D15–D19, tasks group 10) got proposal-verifier APPROVE;
its 5 notes were applied before code (BOOKED is not success; keep the
shell R1 test; a retry-failure test; scope wording; an Impact item 10,
later dropped because those test files are new on this branch).

- **Paperwork (10.1):** proposal Impact 7–9, tasks ground rules and 7.1/7.2,
  and this file's "Test edits" headings now agree.
- **Confirmations (10.2):** `X2: a booking approval that fails at the core is
  not shown as success`, `X2: a booking approval that disburses says so`,
  `X2: a disbursement retry that fails again is not shown as success`.
- **Logs (10.3):** `P3: an error message over several lines is not logged`
  (unit) and `P3: an unexpected error is logged without its message` (e2e,
  `cases-read.e2e-spec.ts`).
- **Versions (10.4):** `D8: the decision card names the stored versions`.
- **Load failures (10.5):** three `U2` tests in
  `src/app/page-load-failures.test.tsx`.
- **Tests (10.6):** new `R1: a case page shows where the user is` on the
  real page; B6 checks the Manila time; the unknown-queue test renders the
  not-found page; the colour scan covers `.ts` sources (all clean);
  `R4: the New application page is refused for other roles` (renamed).
- **Build and tests (10.7):** `pnpm build && pnpm test` green: API 110 unit
  and 237 e2e, console 32 files (166 tests); no Jest timer warning;
  `pnpm lint` clean; `openspec validate --all --strict` 13 passed.
- Not re-walked in the browser: the booking toasts and load-failure pages
  need a failing API; they are covered by the tests above.

## Re-review and follow-up (2026-11-29, task 10.8)

A fresh re-review of 95336fe: nothing blocking; every claimed fix is in the
code and each new test fails without it. Its main note: the confirmation
check was a deny-list, stricter wording in the spec. Fixed as an allow-list
(design D15: `succeedsWith`), verifier APPROVE (4 cosmetic notes applied).
New tests: `X2: a booking approval whose disbursement has not finished is
not shown as success`, `X2: an unreadable booking reply is not shown as
success`; the unknown-queue test checks that `queues/not-found.tsx` does
not exist. `pnpm build && pnpm test` green: API 110 unit and 237 e2e,
console 168; lint clean; `openspec validate --all --strict` 13 passed.
Left as a PR known issue: `apps/api/src/database/cli.ts` (migrate/seed
command, not the request path) logs a scrubbed `err.message`.

