# Proposal: refine-bell-and-filters

## Why

Nathalia looked at change `add-audit-log-and-alerts` in Chrome and asked for two fixes before it ships:
- **The audit log's User and Action filters** are native browser dropdowns. Their arrow sits off from the console's
  own choice lists, and they ignore the console's existing rule that choice lists are the console's
  keyboard-usable component (staff-console "Choice lists are usable by keyboard").
- **The bell's entries** read like codes ("PL-000013 · Ana Dizon / Check booking"). She asked for plain, descriptive
  sentences, with a grey icon beside each.

This change only touches the console. The API, the bell's count and the maker-checker rule are unchanged.

Acceptance criteria touched:
- **R1, R5**: the bell still lists only the user's own waiting work, and never a booking they prepared.
- **U4** (case figures and labels stay readable): the bell's text is readable.
- **B6**: the audit log filters still narrow the log.

## What Changes

- **Audit log filters use the console's `Select`.** User and Action use the same component as every other choice
  list (Simulator controls, the officer's forms), so they look and behave the same and are keyboard-usable. The
  component submits through a hidden input (`name`), so the page keeps its plain GET form.
- **Bell entries are plain sentences with a grey icon.** Each entry says, in words, whose loan, its amount, and what
  the user should do. For example:
  - "Ana Dizon's ₱60,000.00 booking was prepared by Marco Bautista and is waiting for your check."
  - "Maria Santos's ₱400,000.00 loan is above your approval authority. Another approver can approve it, or you can
    decline it."

  A grey icon for the kind of work sits beside each entry, and the case reference stays as small grey text under it.

## Capabilities

### Modified Capabilities

- `staff-console`: "The top bar shows the work waiting for the user". Each entry is a plain sentence naming the
  applicant, the amount and the next step, with an icon, instead of a short label.
- `audit-log`: "The console shows the audit log to the testing account". The User and Action filters are the
  console's keyboard-usable choice lists.

## Impact

- **Console**: `apps/backoffice/src/lib/notifications.ts`, `components/shell/notification-bell.tsx`,
  `app/audit-log/page.tsx` and a new client wrapper `app/audit-log/filter-select.tsx`.
- **Tests**: they change with the wording (the spec delta), and none is loosened:
  - `notifications.test.ts`: the exact texts become the new sentences, and the maker-checker and count checks are
    unchanged;
  - `audit-log-page.test.tsx`: the selects are read through the `Select` trigger's `value`, as the simulator tests
    already do.
- **No API, contract or migration change.** No `railway up` is needed; it ships with PR #14.
- **ADR rules relied on:** ADR-002 R8 (display only; the API decides). ADR-001 R7 (pesos are formatted for display
  from centavos).

## Assumptions

- **A-87**: bell entries are sentences built from the queue item's applicant, amount and stage. Amounts show in
  pesos with centavos, like everywhere in the console. Nathalia asked for descriptive, non-technical text.
