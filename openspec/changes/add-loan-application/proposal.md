# Proposal: add-loan-application

## Why

Nothing in the system holds a loan yet. Decisioning, referral review and
booking (slices 3 to 5) all act on a case, so this slice creates the case: a
loan officer captures a personal loan application, the API checks it against
the product limits and saves it as a case in Submitted status. It also lays
the rails every later slice runs on: a state machine that refuses illegal
status changes, and an append-only activity history written in the same
transaction as each change. This is slice 2 of the build plan.

Acceptance criteria satisfied: **A1**, **A2** and **A3** in full. **R4** at
case level (a user cannot view a case outside their role; slice 1 covered
queues). **B6** starts here: the creation of a case is the first history
entry, and every later transition writes one through the same mechanism.
**B7** (new: status changes only along docs/domain.md §9; anything else is 409
and changes nothing) in full at the service level; slices 3 to 5 add HTTP
tests as their transition endpoints appear. **U2** for the application form (readable field errors). **U3** for the
first screens that show applicant data (labelled synthetic). **R6** extends to
the new routes (each declares its roles; the route inventory test covers
them). **P4** applies to the new body and to case IDs in routes. **R1**: a signed session token without
an expiry is now refused (slice 1 known issue).

## What Changes

- **Seeded applicants**: the six synthetic applicants in `docs/domain.md` §4
  (name and birth date), selectable on the form. Their bureau, AML and core
  data stay with the simulators in slice 3, looked up by applicant ID.
- **Submit an application**: `POST /cases` (loan officers only) takes the
  applicant, amount, tenor and declared monthly income, all money in integer
  centavos. Out-of-limit, missing, mistyped or undeclared input gets 400 with
  field errors and nothing is saved. A valid application becomes a case in
  `SUBMITTED` with a readable reference (e.g. `PL-000001`) and its first
  history entry, in one transaction.
- **No duplicate cases**: the request carries an `Idempotency-Key` header. A
  repeat with the same key and body returns the original case; the same key
  with a different body gets 422; a missing key gets 400.
- **Case state machine**: the full status set and transition table from
  `docs/domain.md` §9, enforced in one place. An illegal transition is refused
  with 409 and changes nothing. Only creation is reachable over HTTP in this
  slice; slices 3 to 5 add the transition endpoints.
- **Activity history**: who, what, when, from-status, to-status and request ID
  for every status change, append-only in code and in the database (a trigger
  rejects updates and deletes).
- **View cases**: `GET /cases` lists the signed-in officer's own cases, newest
  first; `GET /cases/:id` returns the case with its history. A case the user
  may not see gets 404, whether or not it exists. A case ID that is not a UUID
  gets 400 (carries forward design D12 of add-staff-auth: route text never
  reaches PostgreSQL unchecked). A refused read of an existing case writes one
  warn log line (request ID, method, route pattern, user ID, case ID; no applicant
  data) so Compliance can trace it, while the response stays the plain 404.
- **Session expiry**: a session token whose `exp` claim is missing or not a
  number is refused with 401.
- **Staff console**: "My applications" list and "New application" form for
  loan officers (header links), with field-level errors in plain language and
  a submit button that cannot double-submit; a case detail page with status
  and history that reads the same after a refresh.

## Capabilities

### New Capabilities

- `loan-applications`: capturing a personal loan application: the seeded
  applicants offered, the product limits enforced, idempotent submission, the
  officer's list of applications, and the console form with readable errors.
- `case-lifecycle`: the case record once it exists: its status, the allowed
  transitions, the append-only activity history, and viewing a case.

### Modified Capabilities

- `access-control`: new requirements that a user sees only the cases their role
  allows (case-level R4), answered 404 otherwise, and that such a refusal is
  logged without personal data (R6); "Routes require a session unless
  public" widens its no-session scenario to the new routes.
- `staff-auth`: "Session expiry and sign-out" gains a scenario: a token
  without a numeric expiry is refused.

## Out of scope

- Automated decision, simulators, referral review, approval, offer, booking:
  slices 3 to 5. A submitted case stays in `SUBMITTED` and appears in no role
  queue until slice 3 decides it.
- Visibility of cases in later states (approvers see cases awaiting approval,
  operations see cases from Approved onward, officers see cases they
  recommended): each lands with the slice that creates those states.
- Creating or editing applicants, editing or withdrawing a submitted
  application, documents, loan purpose: not in the challenge's required
  capabilities (docs/domain.md §11).
- A confirm dialog on submit (U1): submitting is the officer's normal data
  entry and is idempotent; U1 is applied to the consequential actions
  (recommend, approve, book) in their slices.
- Paging the "My applications" list: an officer's case count stays small in
  the MVP.

## Assumptions

Recorded in `docs/assumptions.md`, each confirmed by Nathalia before this
proposal: A-18 (pick a seeded applicant, enter income, amount and tenor), A-19
(invisible case → 404), A-20 (`Idempotency-Key` required; 200 on replay, 422 on
a different body), A-21 (income ₱1 to ₱10,000,000 in whole pesos), A-22
(history append-only in the database too), A-23 ("My applications" list).
Fixing the token-without-expiry known issue in this slice was also her choice.

## ADR rules relied on

- ADR-001 R1 (money as integer centavos, `BIGINT`, fields ending in
  `Centavos`), R5 (no money arithmetic outside the money module; this slice
  only compares and checks whole pesos, and the console formats for display),
  R7 (pesos formatted only in the UI; the API's validation messages name the
  peso limits as fixed text kept next to the limits, never computed from
  centavos).
- ADR-002 R4 (each new route declares its roles), R5 (case visibility checked
  in the service layer), R6 (the creating officer comes from the session, never
  the body), R7 (a refused request changes nothing), R8 (the console hides
  officer-only links as a convenience only).
- ADR-003 is for booking and keeps its server-derived key; this change uses a
  client-supplied `Idempotency-Key` for creation, the alternative ADR-003
  names, because before a case exists there is no ID to derive a key from.
- AGENTS.md non-negotiables 1, 2, 4, 5, 10, 12, 13 and 15.

## Impact

- `apps/api`: new `applicants` and `cases` modules; one new migration
  (applicant, case status type, case, case history with its append-only
  trigger, case reference sequence); applicant seed; `SessionService.verify`
  checks `exp`.
- `apps/backoffice`: "My applications", "New application" and case detail
  pages; header links for loan officers; a money helper that parses and
  formats pesos without floats.
- `docs/`: `AGENTS.md` "Where to edit" gains the applicants and cases modules;
  `README.md` mentions the seeded applicants; one evidence-log line.
- Already updated alongside this proposal: `docs/acceptance-criteria.md` adds
  **B7** (the state-machine rule, AGENTS.md non-negotiable 10, had no AC ID)
  and rewords **P4** to cover route parameters and the fixed 4xx answers the
  api-errors spec already has (slice 1 known issue 5); `docs/assumptions.md`
  adds A-18 to A-23.
- No new runtime dependencies.
