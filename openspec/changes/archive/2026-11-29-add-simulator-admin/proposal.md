# Proposal: add-simulator-admin

## Why

This is a working MVP with demo data, not a demo. Today every staff role
(loan officer, approver, loan operations) sees "Simulator controls" and can
make the credit bureau or the core bank fail (A-26). No bank's staff would
have that. The fault switches must stay, because non-negotiable 14 and the X1
and X2 tests depend on them. But switching faults is a testing job, so it
moves to a separate seeded testing account (Nathalia, 2026-11-29).

## What Changes

- **A seventh seeded account**: `test.admin` ("Test Admin"), role
  `TEST_ADMIN` (label "Test admin"), with no authority and no grades. It
  uses the same demo password as the staff accounts.
- **Only `TEST_ADMIN` reads and sets simulator modes.** Staff roles get 403
  from `GET`/`PUT /simulators`. The console menu shows Simulator controls
  only to the testing account. A staff user who opens the address directly
  is sent to their own queue (as A-63).
- **The testing account can read every case and act on none.**
  - `GET /cases` returns every case to it, newest first.
  - `GET /cases/:id` returns any case.
  - Every case action still refuses it with 403, because no action route
    lists the role (deny by default, ADR-002 R4).
  - It has no queue. Its landing queue is `null`, and it lands on
    Simulator controls.
- **Console for the testing account**:
  - A "Testing" menu group with "Simulator controls" and "All cases".
  - Case pages are read-only, with a Next action panel that says testing
    accounts take no case actions.
  - The sign-in page's demo accounts list Test Admin apart from the staff.
- **Staff menus** lose the "Demo tools" group.
- **Docs**: ADR-005 R4 and ADR-002 (context) amended; domain.md §2 (roles
  table, who toggles faults); A-26 superseded by A-65 to A-68; README's
  Simulator controls note.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `simulated-providers`: "Simulator controls" is for the testing account
  only. Staff roles get 403. The existing scenarios now run as Test Admin.
- `staff-auth`:
  - seven seeded accounts (adds `test.admin`);
  - the current user's landing queue is `null` for the testing role;
  - sign-in takes the testing account to Simulator controls and lists it
    apart in the demo accounts.
- `access-control`: new requirement: the testing account reads every case
  and gets 403 from every case action.
- `loan-applications`: the case list returns every case to the testing
  account. Approvers and loan operations still get 403.
- `staff-console`:
  - staff menus no longer show Simulator controls;
  - the testing account's menu (Testing: Simulator controls, All cases);
  - a staff user opening Simulator controls is sent to their queue;
  - new requirement: the testing account reads cases without acting.

## Impact

- **API**:
  - `users/staff-role.ts` (role, landing queue `null`);
  - a new migration adding `TEST_ADMIN` to the `staff_role` enum;
  - `database/seed/staff-users.ts`;
  - `simulators.controller.ts` (`@Roles('TEST_ADMIN')`);
  - `cases.controller.ts` and `cases.service.ts` (list and read for the
    testing role);
  - `cases/case-visibility.ts`;
  - `auth.controller.ts` (`/auth/me` lists the role).

  No change to any case action route, rule, money or decision code.
- **Console**:
  - `lib/session.ts` (role, label, landing path);
  - `components/shell/nav-config.ts`;
  - `components/staff-shell.tsx` (no queue count without a queue);
  - `lib/next-step.ts`;
  - `lib/demo-accounts.ts` and the sign-in demo dialog;
  - `app/cases/page.tsx` ("All cases" title for the testing account);
  - `app/simulators/page.tsx` (403 redirects home);
  - `lib/getting-started.ts` (no card for the testing role).
- **Tests**:
  - The e2e `setFault` helper and its seven callers sign in as Test Admin
    instead of a staff user. This is test plumbing; assertions are
    unchanged.
  - Console R1 menu tests stop expecting Simulator controls for staff.
    That expectation changes because Nathalia changed the behaviour.
  - The seed tests expect seven users.
  - New scenario tests for every new scenario.
- **ADR rules relied on**:
  - ADR-002 R4 (deny by default: the new role is refused everywhere it is
    not listed), R5 (case visibility in the service), R8 (the UI hides as
    a convenience);
  - ADR-005 R4, amended: faults are switchable from Simulator controls by
    the testing account, and in tests.

## Out of scope

- A production "off" switch for the simulators: the testing account is the
  control.
- Hiding the demo accounts on sign-in: kept (A-16, Nathalia).
- Any other admin feature: user management stays deferred (domain.md §11).

## Assumptions (recorded in docs/assumptions.md)

- **A-65** (Nathalia): a seeded testing account `test.admin` ("Test Admin",
  role `TEST_ADMIN`) is the only role that reads or sets simulator faults.
  It replaces A-26's "any signed-in role".
- **A-66** (Nathalia): the testing account can read every case and takes no
  case action.
- **A-67** (Nathalia): the sign-in demo accounts list Test Admin apart from
  the staff, as a testing account.
- **A-68** (Claude proposed, confirmed by Nathalia):
  - it lands on Simulator controls, and its landing queue is `null`;
  - its menu is "Testing": Simulator controls and All cases;
  - All cases is `GET /cases` returning every case, newest first, in the
    officer list's shape;
  - its case pages are read-only, with a Next action panel saying so.
