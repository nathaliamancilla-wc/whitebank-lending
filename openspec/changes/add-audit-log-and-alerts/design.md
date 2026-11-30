# Design: add-audit-log-and-alerts

## Context

This change builds on `polish-case-ui` (branched from it): it reuses `StatGrid`, `historyTimelineItem` and the plain
history labels.

Facts read from the code:
- **Queues.** `GET /queues/{referrals,approvals,bookings}` answer per role with `{ items, count }`
  (`apps/api/src/queues/queue.response.ts`). Booking items carry `stage` (`READY_TO_PREPARE`, `AWAITING_CHECK`,
  `EXCEPTION`) and `preparedBy`. Approval items carry `approvable` and `notApprovableReason`.
- **The console already loads the queue.** `components/staff-shell.tsx` (the signed-in layout) fetches the role's
  queue to show the sidebar count, and keeps only `count`.
- **History.** `case_history` (`CaseHistoryEntry`) is append-only: a database trigger refuses UPDATE and DELETE
  (A-22). It has a BIGINT identity `id` (the order of entries), `case_id`, `actor_id`, `actor_role`, `action`,
  `from_status`, `to_status`, `occurred_at` and `request_id`. The case reference is derived from the case number
  (`case.view.ts`).
- **Validation and access.** A global `ValidationPipe` uses `whitelist` and `forbidNonWhitelisted`
  (`app.setup.ts`). No endpoint takes query parameters yet. The global role guard refuses any route without
  `@Roles` (R6), and `access-control.e2e-spec.ts` lists the known routes.
- **Offer terms.** They come from `offer-terms.ts` (`addOnInterestCentavos`). An accepted offer is built from the
  terms stored on `OfferAcceptance` (`case-booking.view.ts`). The simulated core books its schedule with
  `addOnScheduleAmounts` (`simulators/core/core.simulator.ts`).
- **Seed.** Applicants are seeded by an upsert on fixed IDs (`database/seed/applicants.ts`). Simulator profiles
  are keyed by full name (`simulators/simulated-data.ts`).

## Goals / Non-Goals

**Goals:**
- Nathalia's four suggestions and the installment, shipped additively, so an older console still works against
  the new API and the reverse (A-80).

**Non-goals:**
- an event store for sign-ins or simulator switches;
- read or unread notifications;
- a compliance role;
- export.

## Decisions

### D1. Three applicants, with profiles that show the knockout

Checked with `decide()` from `apps/api/src/decision/engine.ts`, as of 2026-12-01:

| Applicant | ID | Birth date | Age | Profile | Example | Outcome |
|---|---|---|---|---|---|---|
| Kyla Mendoza | `…6f07` | 2007-06-18 | 19 | full file, ₱1,000 obligations, 1 year, stable inflow | ₱30,000 / 12, income ₱25,000 | `AUTO_DECLINED`, `AGE_OUT_OF_RANGE`, not scored |
| Paul Villanueva | `…6f08` | 2006-05-03 | 20 | full file, ₱1,500, 2 years, stable | ₱50,000 / 12, income ₱30,000 | `AUTO_DECLINED`, `AGE_OUT_OF_RANGE` |
| Ana Dizon | `…6f09` | 2005-03-15 | 21 | full file, ₱2,000, 3 years, stable | ₱60,000 / 12, income ₱40,000 | `AUTO_APPROVED`, 713, grade B |

The profiles are good on purpose, so the age knockout is visibly what declines Kyla and Paul (non-negotiable 6). A
birth date of 2005-12-02 would make Ana 20 and knocked out, so the boundary is exact.

The ages hold until 2027-03-15 (Ana's birthday), past the existing note's February 2027. The note moves to Lito's
2027-02-10.

### D2. Estimated installments in the case view only (ADR-001 R8, amended)

The installments are added in the case view, not in `OfferTerms`, so nothing stored changes.

- `offer-terms.ts` exports `offerInstallments(principalCentavos, interestCentavos, tenorMonths)`, which returns
  `{ monthlyInstallmentCentavos, lastInstallmentCentavos }`. It takes them from `addOnScheduleAmounts` (rows 0 and
  n−1).
- `case-booking.view.ts` spreads it into both offer paths: the live terms, and the terms stored at acceptance.
- `OfferView` gains the two fields.

It is an **estimate**, a stand-in for the core's quote:
- It is never stored, never sent to the core, and never checked against the booking reply.
- The core's schedule at booking stays the schedule of record (ADR-001 R6). Nathalia approved the R8 amendment and
  chose the estimate over a booking-time row check, which would have changed `booking/core-reply.ts` the day before
  the deadline.
- With our simulated core the two agree, because it uses the same split.
- The money module stays the only place with rounding (non-negotiable 5).
- The console labels the tile "Est. monthly installment".

### D3. `GET /audit-log`: a new `audit` module, read-only

`apps/api/src/audit/` holds `audit.module.ts`, `audit.controller.ts`, `audit-log.query.ts` (the DTO),
`audit-log.service.ts` and `audit-log.response.ts`.

- **Access.** `@Roles('TEST_ADMIN')`. The global guards give 401 and 403.
- **Query DTO.** Every field is optional and a string:
  - `caseReference`: `^PL-\d{6,18}$` (the case number is BIGINT; capped for the same reason)
  - `actor`: `^[a-z]+\.[a-z]+$`, up to 64 characters
  - `action`: `^[A-Z_]{1,64}$`
  - `before`: `^[1-9]\d{0,17}$` (at most 18 digits, below BIGINT's maximum, so Postgres never sees an out-of-range value)
  - `limit`: `^\d{1,3}$`, then checked in the DTO to be 1–100

  They are kept as strings, so the result does not depend on whether `transform` is enabled; `app.setup.ts` is read
  first to confirm. An unknown parameter is refused by `forbidNonWhitelisted`, and a field error names it (P4, U2).
  Whitelisting cannot see keys named like `Object.prototype` members (`constructor`, `__proto__`, `toString`), so
  the controller also refuses any own key of the raw query that the DTO does not declare (code review), with the
  same field-error shape.
- **Query.**
  - `case_history`, joined to `staff_user` (actor name and username) and `loan_case` (number, for the reference).
  - Filters: `loan_case.number = parsed reference number`, `staff_user.username = actor`, `h.action = action`, and
    `h.id < before`.
  - `ORDER BY h.id DESC LIMIT limit + 1`. When the extra row exists, `nextBefore` is the ID of the last returned row;
    otherwise it is null.
  - IDs are BIGINT and returned as strings.
- **Response.**
  ```
  { items: [{ id, caseId, caseReference, actor: { id, displayName, role }, action, fromStatus, toStatus, occurredAt, requestId }], nextBefore }
  ```
  `role` is the stored `actor_role` (the role at the time).
- **No write path.** No route writes, and the service only reads. Nothing new is logged, so the existing
  request-ID log line still holds no personal data.

### D4. Console "Audit log" page: server-rendered, filters by GET form

`app/audit-log/` holds `page.tsx`, `layout.tsx`, `loading.tsx` and `error.tsx`, following `app/simulators/`.

- **Loading.**
  - The page reads `searchParams` (`case`, `actor`, `action`, `before`), builds the API query and calls
    `serverApiFetch('/audit-log?…')`.
  - 403 → `redirect('/')`, which sends the user to their queue (R4, as Simulator controls does).
  - 400 → the page keeps the filter form and shows the API's field errors next to their filters (P4). It lists no
    entries.
  - Any other failure → `LoadFailed` with the request ID.
  - `searchParams` is a promise in Next 16, and a value may be `string | string[]`. `auditQueryFrom` takes the first
    value of an array, drops empty ones, and builds the API query with `URLSearchParams`, so values are always
    encoded.
- **Filters.** A plain `<form method="get">`, which works without client JavaScript:
  - Case: a text input.
  - User: a native select of the seven demo usernames from `lib/demo-accounts.ts`.
  - Action: a native select of the codes in `lib/history-labels.ts`, shown by their plain label.
  - "Apply" and "Clear" (a link to `/audit-log`).

  The custom `Select` is not used here because a GET form needs native fields. The labels are the same.
- **Table.** Columns: When, Who (name and role), Case (a link to `/cases/<id>`), What happened (plain label plus the
  code in grey mono text, as in `history-entry`), Change (from → to). Its classes match the repayment schedule
  table.
- **Paging.** "Older entries" is a link carrying the filters and `before=nextBefore`. "Newest" is a link without
  `before`.
- **Limit note.** A callout says that every case action is listed, and that sign-ins and simulator switches are not
  recorded (A-85).
- **Menu.** `nav-config.ts`, TEST_ADMIN Testing group: Simulator controls, **Audit log** (`ScrollText` icon), All
  cases.

### D5. Notification bell: a pure mapping, then a small client popover

- **`lib/notifications.ts`** exports `waitingWorkFor(user, queue)`, which returns
  `{ count, items: { caseId, reference, applicantName, text, href }[], queueHref }`:

  | Queue | Item | Text | Link |
  |---|---|---|---|
  | referrals | every item (the queue already holds only the officer's own referrals) | "Recommend a decision" | `#referral` |
  | approvals | approvable | "Approve or decline" | `#referral` |
  | approvals | not approvable | the approvals queue's flag for its reason (`APPROVAL_BLOCK_FLAG`): "Above your approval authority", "Grade outside your approval grades", "Decline only: the officer recommended decline" or "Decline only: no approvable grade" (code review) | `#referral` |
  | bookings | `READY_TO_PREPARE` | "Prepare booking" | `#booking` |
  | bookings | `AWAITING_CHECK`, `preparedBy.id !== user.id` | "Check booking" | `#booking` |
  | bookings | `AWAITING_CHECK`, prepared by the user | left out (maker-checker, R5) | |
  | bookings | `AWAITING_CHECK`, `preparedBy` null (no preparation recorded; should not happen) | "Check booking" | `#booking` |
  | bookings | `EXCEPTION` | "Retry needed" | `#booking` |

  `count` is the number of kept items.
- **`staff-shell.tsx`** keeps the queue `items` and passes `waitingWork` (or `'unavailable'` when the queue could not
  be read, or `null` for the testing account) through `ShellFrame` to `Topbar`. The sidebar count is unchanged.
- **`components/shell/notification-bell.tsx`** is a client component:
  - A Bell icon button with a gold count badge, shown only when count > 0. Its `aria-label` is
    "Notifications, N cases waiting for you", and it has `aria-expanded` and `aria-controls`.
  - The popover lists the first five items as links ("PL-000005 · Joel Reyes", with the text under it), then
    "View all in <queue>".
  - Escape and a click outside close it, and focus returns to the button.
  - Unavailable state: no badge, and the popover says "Your waiting work could not be loaded."
  - It uses tokens only.
- **Freshness.** It is fresh after every server render: any full load, and `router.refresh()` after an action. Like
  the sidebar count, it is not live-pushed (A-84).

### D6. Docs and AGENTS.md

- `docs/adr/001-money-and-interest.md`: the R8 amendment (estimated installment) and its status line, approved by
  Nathalia.
- `docs/domain.md`:
  - §4 rows;
  - §7: the estimate;
  - §11: the bell's live list is built, while push, e-mail and read state stay deferred; the audit role stays
    deferred, while the testing account's audit log exists.
- `docs/assumptions.md` A-83 to A-86, and A-68 amended.
- README: applicants and the testing account's tools.
- AGENTS.md "Where to edit" row: "Cross-case audit log (read-only, testing account) | `apps/api/src/audit/`"
  (commit scope `workflow`).

## Risks / Trade-offs

- **The bell is only as fresh as the last server render.** That is acceptable for a demo console, and stated.
- **The audit log pages by ID**, so filtering by case reference uses the case-number join and a sequential scan.
  That is fine at demo size; an index on `case_history(case_id, id)` is noted as a production follow-up.
- **The applicant count changes from 6 to 9.** The tests pinning six change with the spec delta, and the README and
  domain doc change too.
- **Deploy order.** The API goes first, so a console with the bell and audit page never meets an API without
  `/audit-log`. Even so, the page treats a 404 as "could not be loaded".

## Migration Plan

1. Run `railway up --service api` from this branch (Nathalia runs it). The release runs `migrate` (no new migration)
   and `seed` (the upsert adds the applicants).
2. Merge. Vercel deploys the console.
3. To roll back, revert. The extra applicants are harmless to older code.
