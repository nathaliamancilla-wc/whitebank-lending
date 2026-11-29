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

**The five declared edits.** Each changes only how the test drives the page;
every assertion is kept:
- `simulator-controls.test.tsx` and `referral-section.test.tsx`: pick the
  option through the combobox.
- `application-form.test.tsx`: picks the applicant through the combobox.
- `landing.test.tsx`: renders Topbar and Sidebar.
- `case-detail.test.tsx`: clicks Confirm after Run decision.

**Changed because Nathalia changed the behaviour during apply.** Each is noted
in the file:
- `sign-in.test.tsx`: P1 reachable now expects no status line (A-62); R1
  opens the "Demo accounts" dialog first.
- `my-applications.test.tsx` and `application-form.test.tsx` (R4 page): a
  refused role is now redirected home instead of shown a message.
