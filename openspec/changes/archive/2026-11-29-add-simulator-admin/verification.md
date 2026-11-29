# Verification: add-simulator-admin

## Automated

- `pnpm build && pnpm test` green: API 24 unit suites (110 tests) and 15 e2e
  suites (241 tests), console 173 tests. `pnpm lint` and typecheck clean.
  `openspec validate --all --strict`: 14 passed.
- New scenario tests:
  - API: `R1: the testing account has no landing queue`;
    `R4: staff roles cannot read or change simulator modes`;
    `R4: the testing account lists every case`; `R4: the testing account reads
    every case and acts on none` (applicants, case creation and six case
    actions: each 403, no case created, statuses and history unchanged).
  - Console: `R1: the testing account sees only testing tools`;
    `R1: the testing account's case page leads back to All cases`;
    `R1: the testing account lands on Simulator controls`;
    `R1: only the testing account sees the Simulator controls link`;
    `R4: the testing account's case page has no actions` (Submitted, referred
    and pending-check cases, viewer with `landingQueue: null`);
    `R4: the All cases page lists every case`;
    `R4: a staff user opening Simulator controls is sent to their queue`;
    `R1: demo accounts are labelled` (Test Admin listed apart).
- Changed tests (design D8): e2e fault switching signs in as Test Admin
  (setFault callers in credit-decision, loan-offers, referral-approval,
  loan-booking, queues, simulators; the simulators X1 log check follows the
  actor); seed and sign-in tests expect seven users; console R1 menu tests no
  longer expect Simulator controls for staff (Nathalia's behaviour change).

## Manual walk (Chrome, 2026-11-29)

Claude's own API on :4100 (built from this branch) and console on :3100 (a
detached worktree of this commit; the user's :3000/:4000 dev servers were
left alone). The dev database was migrated (`AddTestAdminRole`) and seeded.

1. Marco Bautista (loan operations) signed in: the menu shows only
   "Closing & booking / Bookings", no Simulator controls. Opening
   `/simulators` directly sent him back to `/queues/bookings`.
2. Test Admin signed in: landed on Simulator controls, menu "Testing:
   Simulator controls, All cases", top bar "Test Admin / Test admin". Set the
   credit bureau to "Outage (fails at once)": the card shows "Failing on
   purpose".
3. Paolo Tan submitted Maria Santos, ₱150,000 / 24 months, through the API
   on :4100 (to keep the browser signed in as Test Admin): PL-000008,
   `REFERRED` with `BUREAU_UNAVAILABLE` (X1). Paolo's `GET /simulators`: 403.
4. Test Admin opened All cases (8 cases, newest first, no "New
   application") and PL-000008: breadcrumbs "Testing / All cases /
   PL-000008", All cases marked current, every section read-only, Next action
   "Testing accounts take no case actions.", no recommendation control.
5. Test Admin set the bureau back to "Working normally"; a read confirmed
   all five simulators `none`. Signed out.

## Review round and fixes (2026-11-29, tasks 5.1–5.5)

Two fresh subagents ran `/spec-review` (nothing blocking, 6 notes) and
`/lending-code-review`. The code review found 1 blocking defect, by running
`db:revert` on a scratch database: the down migration named
`case_history_entry`. It also had 3 non-blocking notes. Nathalia chose to fix
everything. The proposal verifier escalated the in-place `down` fix as a
human call, and Nathalia allowed it (A-69: `up` unchanged).

- `R1: the testing role's migration can be undone only without a testing
  account` (e2e, in a rolled-back transaction): refused while Test Admin
  exists; succeeds after deleting it; three staff roles; all three columns
  retyped.
- `R4: booking actions refuse the testing account in the service` (unit: five
  methods, 403 before any dependency is touched).
- `R4: the testing account reads every case and acts on none` now also covers
  referral decline, offer decline, booking rejection, both retries and the
  three queues. It also compares the row counts of nine record tables.
- `U3: console simulator controls are labelled simulated (as Test Admin,
  under Testing)`: breadcrumbs "Testing/Simulator controls".
- Specs: access-control "Users see only the cases their role allows" and
  staff-console "The case page shows the viewer's next action in one place"
  are modified to name the testing account.
- `pnpm build && pnpm test` green: API 111 unit and 242 e2e, console 174;
  lint clean; `openspec validate --all --strict` 14 passed.
- Not fixed, PR known issue: `ReferralsService.decline` relies on the route
  guard alone (pre-existing; that path never used visibility).
