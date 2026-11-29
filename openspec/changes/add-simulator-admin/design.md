# Design: add-simulator-admin

## Context

Simulator controls (A-26, ADR-005 R4) are open to every staff role. Nathalia
decided that only a separate testing account switches faults. That account
can also read every case, to see what a fault did, but it acts on none. Roles
are a Postgres enum (`staff_role`) and a TypeScript union (`StaffRole`). The
global roles guard refuses every route that does not list the caller's role
(ADR-002 R4). Case reads go through `canViewCase` (ADR-002 R5).

## Goals / Non-Goals

**Goals**
- Staff roles cannot read or change simulator modes, in the API or the
  console.
- The testing account switches faults, lists and reads every case, and is
  refused every case action.
- X1 and X2 stay demonstrable live by signing in as Test Admin.

**Non-Goals**
- A production switch, user administration, or any change to case actions.

## Decisions

### D1. `TEST_ADMIN` joins the role union and enum

- `STAFF_ROLES` gains `'TEST_ADMIN'`, and `StaffRole` follows. The name
  `StaffRole` stays: renaming it would touch every file for no behaviour.
- A comment says the testing role is not bank staff.
- A new migration runs `ALTER TYPE staff_role ADD VALUE IF NOT EXISTS
  'TEST_ADMIN'`. Migrations run with `transaction: 'each'`, and PostgreSQL 16
  allows `ADD VALUE` in a transaction. The seed, which uses the value, runs
  later in its own transaction.
- `down` cannot drop an enum value. It re-creates the type without
  `TEST_ADMIN` (rename, create, then cast all three columns that use it:
  `staff_user.role`, `case_history_entry.actor_role` and
  `booking_attempt.actor_role`, then drop the old type). It refuses with a
  clear error if any of those rows still holds `TEST_ADMIN`.
- The migration gets a new timestamp after `1796274000000`. Applied
  migrations are never edited.

Alternative rejected: a boolean `is_test_admin` on staff users. It would
bypass the roles guard and need a second check everywhere.

### D2. Route roles

- `simulators.controller.ts`: both routes become `@Roles('TEST_ADMIN')`.
- `cases.controller.ts`:
  - `GET /cases` becomes `@Roles('LOAN_OFFICER', 'TEST_ADMIN')`;
  - `GET /cases/:id` adds `'TEST_ADMIN'`.
- `auth.controller.ts`: `GET /auth/me` adds `'TEST_ADMIN'`.
- No action route changes. The guard therefore refuses the testing role
  with 403 before any service code runs (A-66).
- Queues stay three roles, so `TEST_ADMIN` gets 403 from every queue.

### D3. Visibility and the case list

- `canViewCase` gets a case `TEST_ADMIN: return true`.
- Action services that check the creator explicitly (A-54) are unaffected,
  because the guard refuses earlier.
- `CasesService.list(actor)`: for the testing role it returns every case,
  newest first, in the `CaseListItemView` shape. For an officer it keeps
  `createdBy = actor.id`.
- The method is renamed from `listOwn` only if the diff stays small;
  otherwise a `listAll` sits beside it.

### D4. Landing queue `null`

- `LANDING_QUEUE` becomes `Record<StaffRole, LandingQueue | null>`, with
  `TEST_ADMIN: null`. The public user view types `landingQueue` as nullable.
- In the console:
  - `landingPathFor('TEST_ADMIN')` is `/simulators`;
  - `StaffShell` fetches a queue count only when `landingQueue` is not
    null;
  - the getting-started card has no entry for the testing role.

### D5. Console navigation

- The staff groups drop `DEMO_TOOLS`.
- `TEST_ADMIN` gets one group, "Testing", with:
  - Simulator controls (`/simulators`), where the account lands
    (`LANDING_PATH`, D4);
  - All cases (`/cases`), marked `home`. It stands in for a queue in
    breadcrumbs and in the current-item mark on case pages.
- `homeOf(role)` returns the item marked `home`, or the queue item.
  Landing is separate (`landingPathFor`), so the account lands on Simulator
  controls while its case pages read "Testing / All cases / PL-…" with All
  cases marked current. The staff-console requirement "The current location
  is always visible" is reworded to say so.
- `app/simulators/page.tsx` changes its hard-coded trail from "Demo tools"
  to "Testing".
- "Back to my work" on load-failure and not-found pages links to `/`. For
  the testing account, `/` lands on Simulator controls, which is its "way
  back" (staff-console "Loading and failures are shown plainly").
- `ROLE_LABEL.TEST_ADMIN = 'Test admin'`.

### D6. Pages

- `app/simulators/page.tsx`: a 403 redirects to `/`, which sends the user
  to their own queue (as A-63).
- `app/cases/page.tsx`:
  - for the testing role, the same list component is titled "All cases",
    with a description saying it is read-only;
  - its "New application" call to action is hidden;
  - the officer page is unchanged.
- `lib/next-step.ts`: for `TEST_ADMIN`, the result is "Testing accounts
  take no case actions." with no section link.
- The referral, offer and booking sections are already gated by role
  (`canRecommend`/`canDecide`, `canAnswer`, `ops`).
- "Run decision" (`case-detail.tsx`) was gated only by
  `status === 'SUBMITTED'`. It relied on only the creating officer being
  able to see a Submitted case, which stops being true here (verifier run
  1). It becomes `status === 'SUBMITTED' && viewer is a loan officer &&
  viewer created the case`, the same condition as `nextStepFor`. The API
  still refuses anyone else (A-54).
- The R4 scenario test renders the real case page for a Submitted, a
  referred and a pending-check case.

### D7. Demo accounts on sign-in

- `DEMO_ACCOUNTS` gains `test.admin`, with a group of "Testing".
- The dialog lists staff first. Test Admin follows under a "Testing
  account" heading, with the note "switches simulated services; reads every
  case".
- The existing staff-auth test that the accounts are demo-only stays.

### D8. Tests

- `test/booking.ts setFault` keeps its signature. Callers pass a Test Admin
  cookie created with `cookieFor(app, 'test.admin')`. This is test
  plumbing, and every assertion is unchanged.
- `credit-decision.e2e-spec.ts` has its own local `setFault` (Paolo's
  cookie). Its callers pass Test Admin's cookie too.
- `simulators.e2e-spec.ts` runs as Test Admin and adds the R4 staff-403
  scenario. This changes three things:
  - the X1 log assertions check Test Admin's user ID instead of Marco's;
  - the "no personal data" check looks for `/Test Admin/` instead of
    `/Marco|Bautista/`;
  - the fresh-API test signs in as Test Admin instead of Paolo and Andrea.

  Each change follows the actor change and is named in the commit.
- Seed tests: seven users, and Test Admin has no authority.
- Console:
  - the R1 menu tests stop expecting "Simulator controls" for staff;
  - the `shell.test.tsx` U3 Demo tools test becomes the Testing-group test;
  - these are behaviour changes, each noted in its file.

### D9. Docs

- ADR-005 R4: "switchable at runtime from the Simulator controls panel by
  the testing account (A-65), and in tests".
- ADR-002 context: "three staff roles plus one testing role".
- domain.md §2:
  - a Test Admin row;
  - "Toggle simulator faults" shows only Test admin;
  - a "Read any case" note for Test admin.
- A-26 is marked "superseded by A-65". A-16 says "seven seeded users".
- README: Simulator controls are reached by signing in as `test.admin`.
- AGENTS.md "Where to edit": no new location.

## Risks / Trade-offs

- **[The testing account can read every case, applicant names included.]**
  The data is synthetic, and every read is still by an authenticated
  session. Refusals are logged as before. Accepted (Nathalia).
- **[A new role widens every role switch.]** An exhaustive `switch` or a
  `Record<StaffRole, …>` fails typecheck when the role is missing. That
  catches `canViewCase`, `LANDING_QUEUE`, `ROLE_LABEL`, `LANDING_PATH`,
  `NAV` and `GETTING_STARTED`.

  Typecheck does not catch checks that only follow from visibility (the
  Run decision button), `role === …` comparisons (`next-step.ts`) or test
  fixtures' role ternaries. Those were found by reading the code; the R4
  case-page test covers the first.
- **[Enum down-migration]** is only safe with no `TEST_ADMIN` users. It
  refuses otherwise, and `db:reset` re-seeds.

## Migration Plan

`pnpm db:migrate` adds the enum value, and `pnpm db:reset` (or the seed)
adds Test Admin. The user's dev database needs both. Rollback: undo the
migration (which refuses while a Test Admin exists, so delete it first) and
revert the commits.

## Review fixes (2026-11-29)

### D10. Fixes from the review round

Fresh spec and code reviews found one blocking defect and nine smaller
items. Nathalia's standing choice is to fix everything.

- **Blocking:** the down migration named `case_history_entry`. The table is
  `case_history`, so `db:revert` could never succeed. The name is fixed in
  place: Nathalia allowed this narrow exception to "never edit an applied
  migration" (A-69, verifier escalation). The migration is unmerged and
  applied only to local dev and test databases, only `down` changes, and
  `up` stays byte-for-byte the same. The fix comes with
  an e2e test runs `down` in a transaction it rolls back:
  - it is refused while Test Admin exists;
  - after deleting Test Admin, it succeeds and the enum keeps only the three
    staff roles.

  Because e2e suites run one at a time (`maxWorkers: 1`), the brief locks
  touch no other suite.
- **Defence in depth:** `BookingService` checks
  `actor.role === 'LOAN_OPERATIONS'` (403, "Your role does not allow this
  action.") before its visibility check, on all five booking actions.
  - Visibility now admits the testing account, so the route guard alone
    should not be the only control (non-negotiables 1 and 2; `assertCreator`
    already does this for officer actions).
  - A unit test calls each method as `TEST_ADMIN` and expects 403 before any
    database access.
- **Tests:**
  - The R4 testing-account e2e also tries referral decline, offer decline,
    booking rejection, both retries and the three queues.
  - It compares row counts of `decision_record`, `recommendation`,
    `referral_decision`, `offer_acceptance`, `booking_preparation`,
    `booking_attempt`, `loan_account` and `disbursement` before and after.
  - A console test renders Simulator controls for Test Admin and checks the
    "Testing / Simulator controls" trail.
- **Specs:**
  - access-control "Users see only the cases their role allows" is
    modified to name the testing account.
  - staff-console "The case page shows the viewer's next action in one
    place" is modified with the testing account's text.
- **Wording:** `seed.ts`'s comment says "six staff users and the testing
  account". The `/cases` load-failure title stays "Your applications": a
  role-neutral title would drift from the staff-console U2 scenario, and the
  item was cosmetic (verifier note).
- **Known, not fixed here:** `ReferralsService.decline` relies on the route
  guard alone. This predates the change, and that path never used
  visibility. It is listed as a PR known issue.
