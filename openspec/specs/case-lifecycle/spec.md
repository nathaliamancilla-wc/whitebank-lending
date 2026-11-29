# case-lifecycle Specification

## Purpose

Owns the loan case once it exists: the statuses it can be in, the only
transitions allowed between them, the append-only history of who changed what
and when, and how staff read a case and its history.

## Requirements

### Requirement: Case statuses and allowed transitions

A case SHALL always be in one of the statuses in docs/domain.md §9 and SHALL
change status only along a transition listed there. Any other status change
SHALL be refused as a conflict (409 problem details when it comes through the
API) and SHALL change nothing: status, history and other records stay as they
were.

#### Scenario: B7 every listed transition is allowed

- **GIVEN** a case in each status that docs/domain.md §9 lists as a starting point
- **WHEN** each listed transition from that status is applied
- **THEN** the case moves to the listed status and one history entry records it

#### Scenario: B7 an illegal transition is refused and changes nothing

- **GIVEN** a case in status `SUBMITTED`
- **WHEN** a change to `BOOKED`, to `SIGNED`, or back to `SUBMITTED` is attempted
- **THEN** each is refused as a conflict (status 409, title "Conflict"), the case is still `SUBMITTED`, and its history has no new entry

#### Scenario: B7 an end status accepts no transition

- **GIVEN** a case in status `AUTO_DECLINED`, `DECLINED`, `OFFER_DECLINED` or `DISBURSED`
- **WHEN** any transition is attempted
- **THEN** it is refused as a conflict and nothing changes

#### Scenario: B7 concurrent transitions from the same status apply once

- **GIVEN** a case in status `SUBMITTED`
- **WHEN** two changes, to `REFERRED` and to `APPROVED`, are attempted at the same time
- **THEN** exactly one succeeds, the other is refused as a conflict, and the history has exactly one new entry matching the final status

### Requirement: Every status change is recorded in the history

Creating a case and every later status change SHALL write one history entry in
the same transaction as the change, recording the acting user and their role,
the action, the status before (none for creation) and after, the time and the
request ID the API generated for the request. If the entry cannot be written,
the change SHALL NOT happen.

#### Scenario: B6 creating a case writes the first history entry

- **GIVEN** Paolo Tan submits a valid application with header `x-request-id: trace-create-0001`
- **WHEN** the case's history is read
- **THEN** its first entry has actor Paolo Tan, role loan officer, action `APPLICATION_SUBMITTED`, no previous status, new status `SUBMITTED`, a timestamp, and the request ID from the response's `x-request-id` header, which is not `trace-create-0001`
- **AND** no history entry anywhere stores `trace-create-0001`

#### Scenario: B6 a change whose history entry fails is rolled back

- **GIVEN** a case in status `SUBMITTED`
- **WHEN** a transition to `REFERRED` is attempted whose history entry cannot be written (its actor is not a staff user)
- **THEN** the attempt fails, the case is still `SUBMITTED`, and its history is unchanged

### Requirement: History is append-only

History entries SHALL never be changed or removed, by the application or by a
direct database statement. The database SHALL refuse any update or delete of a
history entry, and any truncation of the history, including one cascaded from
the case table.

#### Scenario: B6 a history entry cannot be changed or deleted

- **GIVEN** a case with its creation history entry
- **WHEN** a database session tries to update that entry's actor, and then to delete the entry
- **THEN** both statements fail with an error saying the history is append-only, and the entry is unchanged

#### Scenario: B6 the history cannot be truncated

- **GIVEN** a case with its history entries
- **WHEN** a database session truncates the history table, and then truncates the case table with `CASCADE`
- **THEN** both statements fail with an error saying a table is append-only (the history, for the first), and the case and its history are unchanged

### Requirement: View a case with its history

A user allowed to see a case SHALL be able to read it: ID, reference,
status, product and configuration version, applicant (ID, name, birth date),
amount, tenor and declared monthly income in centavos, creator, creation
and change times, history oldest first, and each of these or none: latest
decision, referral part, offer and pre-booking checklist (none before
Approved), booking (maker, checker, outcome), loan account with schedule,
disbursement, and booking attempts oldest first.

#### Scenario: A3 data and status are unchanged after a refresh

- **GIVEN** Paolo Tan created a case for Maria Santos, ₱150,000 for 24 months, income ₱85,000
- **WHEN** he reads that case again, including from a newly started API instance
- **THEN** every field equals what was returned when it was created, including status `APPROVED`, its two history entries (submitted, then decided) and its decision

#### Scenario: A3 a disbursed case reads the same after a restart

- **GIVEN** Paolo Tan's Maria Santos case was signed, prepared by Marco Bautista and approved by Ella Reyes, and is `DISBURSED`
- **WHEN** Marco reads it from a newly started API instance
- **THEN** its offer, booking, loan account, schedule, disbursement, attempts and history equal what the approval returned

#### Scenario: A3 console case page shows the same after a reload

- **GIVEN** Paolo Tan is on the detail page of his new case
- **WHEN** he reloads the page
- **THEN** it shows the same reference, applicant, amount in pesos, tenor, income, status, decision and history entries

### Requirement: Case IDs in routes must be UUIDs

A case route given an ID that is not a UUID SHALL answer 400 problem details
with an `errors` entry for `id`, before any database query, never 500.

#### Scenario: P4 malformed case ID is refused

- **GIVEN** Paolo Tan is signed in
- **WHEN** he requests the case `not-a-uuid`, then a case ID containing an encoded null character (`%00`), then a 37-character ID
- **THEN** each response is 400 problem details with an `errors` entry for `id`, and no error is logged

### Requirement: A referred case moves to a decision only by deciding again

Deciding an outage referral again (X3) SHALL be the only way a `REFERRED`
case moves to `APPROVED`, `AUTO_DECLINED` or back to `REFERRED`. Any other
status change along those moves SHALL be refused as a conflict and change
nothing, like any transition not listed in docs/domain.md §9.

#### Scenario: B7 a referred case moves to a decision only by deciding again

- **GIVEN** a case in status `REFERRED`
- **WHEN** a change to `APPROVED`, `AUTO_DECLINED`, `REFERRED`, `SIGNED` or `BOOKED` is attempted as anything other than deciding the case again
- **THEN** each is refused as a conflict, the case is still `REFERRED`, and its history has no new entry

#### Scenario: B7 deciding again moves a referred case along its own transitions

- **GIVEN** three cases in status `REFERRED`
- **WHEN** each is moved as a decide-again to `APPROVED`, `AUTO_DECLINED` and `REFERRED` respectively
- **THEN** each move is applied with one history entry from `REFERRED`
