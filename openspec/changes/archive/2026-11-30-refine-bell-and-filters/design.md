# Design: refine-bell-and-filters

## Decisions

### D1. `waitingWorkFor` returns a sentence and a kind

Each `WaitingItem` gains `kind`: `'recommend' | 'approve' | 'decline-only' | 'prepare' | 'check' | 'retry'`. Its
`text` becomes a full sentence. The amount is `formatPesos` of the queue item's centavos (display only, ADR-001 R7).
For approvals, the amount is the recommendation's amount when it is a counter-offer, otherwise the requested amount.

| Queue item | Kind (icon) | Sentence |
|---|---|---|
| referral | `recommend` | "{name}'s {amount} application was referred to you. Recommend a decision." |
| approval, approvable | `approve` | "{name}'s {amount} loan is waiting for your approval or decline." |
| `ABOVE_AUTHORITY` | `decline-only` | "{name}'s {amount} loan is above your approval authority. Another approver can approve it, or you can decline it." |
| `GRADE_NOT_ALLOWED` | `decline-only` | "{name}'s {amount} loan has a grade you cannot approve. Another approver can approve it, or you can decline it." |
| `DECLINE_RECOMMENDED` | `decline-only` | "The officer recommended declining {name}'s {amount} loan. You can decline it." |
| `NO_APPROVABLE_GRADE` | `decline-only` | "{name}'s {amount} loan has no approvable grade, so it can only be declined." |
| any other block (or none) | `decline-only` | "You cannot approve {name}'s {amount} loan. You can decline it." |
| `READY_TO_PREPARE` | `prepare` | "{name}'s {amount} loan is signed. Prepare its booking." |
| `AWAITING_CHECK` | `check` | "{name}'s {amount} booking was prepared by {maker} and is waiting for your check." With no recorded maker: "{name}'s {amount} booking is waiting for your check." |
| `EXCEPTION`, status `BOOKING_FAILED` | `retry` | "Booking {name}'s {amount} loan failed at the simulated core. Retry the booking." |
| `EXCEPTION`, status `BOOKED` (booked, payout not finished; A-55) | `retry` | "{name}'s {amount} loan is booked but not paid out yet. Retry the payout." |
| `EXCEPTION`, any other status (`DISBURSEMENT_FAILED`) | `retry` | "Paying out {name}'s {amount} loan failed. Retry the payout." |

The maker-checker exclusion and the count are unchanged.

### D2. Bell entry layout

Each entry has:
- a grey Lucide icon in a `bg-slate-100 text-slate-500` circle, by kind:

  | Kind | Icon |
  |---|---|
  | recommend | `Inbox` |
  | approve | `Gavel` |
  | decline-only | `CircleSlash` |
  | prepare | `ClipboardList` |
  | check | `ClipboardCheck` |
  | retry | `RotateCcw` |

- the sentence (13px, ink);
- the reference under it (11px mono, slate-500).

The panel widens to `w-96`, still capped by the viewport. The icons are `aria-hidden`, because the sentence carries
the meaning.

### D3. Filter selects

`app/audit-log/filter-select.tsx` is a client component, `FilterSelect({ name, defaultValue, options, labelledBy,
placeholder })`. It holds its own value and renders the console's `Select` with `name`, whose hidden input submits it.
- The options lead with the "any" choice (value `''`).
- A value from the address that is not in the list is added, so Apply keeps it.
- The page passes `labelledBy` from `Field`'s `labelId`.

## Risks

- **Longer text in the bell.** The panel is wider and each entry wraps, and only five entries are shown, so it stays
  short.
