# Tasks: add-simulator-admin

## Ground rules

- Interfaces first, then implementation, then tests (AGENTS.md).
- Existing tests keep every assertion, with two kinds of exception:
  - The e2e `setFault` callers pass a Test Admin cookie (test plumbing,
    design D8).
  - The console R1 menu, U3 Demo-tools and seed-count tests change because
    Nathalia changed the behaviour.

  Each changed test is named in the commit that changes it.
- After each group: `pnpm --filter @whitebank/api test` and
  `pnpm --filter @whitebank/backoffice test`, typecheck and lint green.

## 1. Role, migration and seed

- [x] 1.1 Add `'TEST_ADMIN'` to `STAFF_ROLES` and make `LANDING_QUEUE`
  `LandingQueue | null` (`TEST_ADMIN: null`); type `landingQueue` as nullable
  in the user view (design D1, D4).
- [x] 1.2 Add migration `AddTestAdminRole` with a timestamp after
  `1796274000000` (`ALTER TYPE … ADD VALUE IF NOT EXISTS`; a `down` that
  refuses while any of the three `staff_role` columns holds `TEST_ADMIN`,
  then re-creates the type and casts all three) and register it in the
  migration list. No existing migration is touched.
- [x] 1.3 Seed `test.admin` / "Test Admin" / `TEST_ADMIN` (no authority, no
  grades).

  Verify: `R1: every seeded user can sign in with their role` (seven users,
  Test Admin `TEST_ADMIN`, authority null) and `R1: the testing account has
  no landing queue`; `pnpm db:reset` on the test DB succeeds.

## 2. API access

- [x] 2.1 `simulators.controller.ts` `@Roles('TEST_ADMIN')`; `auth.controller.ts`
  `/auth/me` adds `TEST_ADMIN` (design D2).
- [x] 2.2 `canViewCase` lets `TEST_ADMIN` see every case; `GET /cases` and
  `GET /cases/:id` add `TEST_ADMIN`; the case list returns every case for it,
  newest first (design D2, D3).
- [x] 2.3 Switch the e2e `setFault` callers (the `booking.ts` helper and
  the local one in `credit-decision.e2e-spec.ts`) to a Test Admin cookie;
  `simulators.e2e-spec.ts` runs as Test Admin (its X1 log and fresh-API
  assertions follow the actor, design D8; the name check becomes
  `/Test Admin/`).

  Verify: the simulators e2e runs as Test Admin (`X1: a user switches the
  bureau to outage and back`, `X2: …`, `X1: invalid simulator settings are
  refused`) plus `R4: staff roles cannot read or change simulator modes`;
  `R4: the testing account lists every case`; `R4: the testing account
  reads every case and acts on none` (applicants, case creation and six
  case actions, each 403, nothing created or changed); every existing X1/X2/B/V e2e passes with the new helper.

## 3. Console

- [x] 3.1 `lib/session.ts`: role, `ROLE_LABEL` "Test admin", landing path
  `/simulators`; `StaffShell` skips the queue count when `landingQueue` is
  null; no getting-started card for the role (design D4).
- [x] 3.2 `nav-config.ts`: staff groups without Demo tools; the "Testing"
  group (Simulator controls, where the account lands via `landingPathFor`,
  D4; All cases marked `home`, used for case-page breadcrumbs and the
  current mark); `homeOf` honours `home` (design D5).
- [x] 3.3 Pages: Simulator controls 403 redirects to `/`, and its trail
  reads "Testing"; `/cases` is "All cases" for the testing role;
  `nextStepFor` says testing accounts take no case actions; "Run decision"
  shows only to the creating loan officer (design D5, D6).
- [x] 3.4 Demo accounts list Test Admin under "Testing account" (design D7).

  Verify:
  - `R1: a loan officer sees the officer's work`, `R1: an approver sees only
    the approvals queue`, `R1: loan operations sees only the bookings queue`
    (no Simulator controls; changed per Nathalia)
  - `R1: the testing account sees only testing tools`
  - `R4: a staff user opening Simulator controls is sent to their queue`
  - `R1: the testing account lands on Simulator controls`
  - `R1: demo accounts are labelled` (Test Admin listed apart)
  - `R4: the testing account's case page has no actions` (real case page:
    Submitted, referred and pending-check cases; the viewer has
    `landingQueue: null`, not the fixtures' role ternary)
  - `R4: the All cases page lists every case`
  - `R1: the testing account's case page leads back to All cases`
  - `U3: console simulator controls are labelled simulated` (as Test Admin,
    Testing group)

## 4. Docs and evidence

- [x] 4.1 ADR-005 R4, ADR-002 context, domain.md §2, A-26 superseded,
  A-16 (seven users), README (design D9). A-65 to A-68 are already
  recorded.
- [x] 4.2 `pnpm build && pnpm test` at the root, all green; `pnpm db:migrate`
  and the seed on the dev database; a manual walk in Chrome recorded in
  `verification.md`:
  - a staff user sees no Simulator controls, and the direct address
    redirects;
  - Test Admin sets the bureau to outage;
  - an officer's new case is referred with `BUREAU_UNAVAILABLE` (X1);
  - Test Admin opens it read-only.
- [x] 4.3 One line in `docs/ai-evidence-log.md`.

## 5. Review fixes (design D10)

- [x] 5.1 Down migration: `case_history` (not `case_history_entry`), fixed in
  place under A-69 (`up` unchanged).

  Verify: `R1: the testing role's migration can be undone only without a
  testing account` (e2e, in a rolled-back transaction: refused while Test
  Admin exists; succeeds after deleting it, leaving the three staff roles).
- [x] 5.2 `BookingService`: role check before visibility on prepare, reject,
  approve, retry booking and retry disbursement.

  Verify: `R4: booking actions refuse the testing account in the service`
  (unit: each method throws 403 for `TEST_ADMIN`, with no database call).
- [x] 5.3 Widen `R4: the testing account reads every case and acts on none`
  (the remaining actions and the queues; record counts per table).
- [x] 5.4 Console: `U3: console simulator controls are labelled simulated`
  is joined by a page test as Test Admin (Testing trail).
- [x] 5.5 `seed.ts` comment; `pnpm build && pnpm test` green; verification
  and evidence log updated.

## Workflow follow-up

- `/spec-review` and `/lending-code-review` in fresh sessions, then archive
  (check that `simulated-providers`, `staff-auth`, `access-control`,
  `loan-applications` and `staff-console` are updated), PR `[add-simulator-admin]
  Move simulator controls to a separate testing account`.
