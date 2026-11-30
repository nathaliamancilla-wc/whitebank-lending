# audit-log Specification

## Purpose

Gives the testing account a read-only, cross-case audit log: every case's
append-only activity history (who, what, which case, before and after, when,
request ID), newest first, filterable and paged, through the API and the
console. It reads the same history the case page shows, so nothing is recorded
twice. Sign-ins and simulator switches are not recorded (A-85).

## Requirements

### Requirement: The testing account reads a cross-case audit log

`GET /audit-log` SHALL return activity-history entries from every case, newest
first. Each entry gives its ID, the case's ID and reference, the actor's ID,
name and role at the time, the action code, the from and to statuses, when it
happened, and the request ID. It SHALL read the existing append-only history
and change nothing.

#### Scenario: B6 the audit log lists every case's history, newest first

- **GIVEN** Paolo Tan submitted two cases, and Rina Aquino approved one of them after referral
- **WHEN** Test Admin reads the audit log
- **THEN** the response is 200 with entries for both cases, newest first, including Rina's approval with her name, role approver, the case's reference, from `PENDING_APPROVAL` to `APPROVED`, its time and request ID

#### Scenario: B6 the audit log matches the case's own history

- **GIVEN** a case with several history entries
- **WHEN** Test Admin reads the audit log filtered to that case, and reads the case
- **THEN** the audit entries are the case's history entries in reverse order, with the same actors, actions, statuses and times

### Requirement: Only the testing account may read the audit log

The audit log SHALL be open to the testing account only. Every staff role
SHALL get 403 and a request without a session 401, as problem details.

#### Scenario: R6 staff roles are refused the audit log

- **GIVEN** a loan officer, an approver and a loan operations user, each signed in
- **WHEN** each reads `GET /audit-log`
- **THEN** each response is 403 problem details with a request ID, and no entry is returned

#### Scenario: R6 the audit log needs a session

- **GIVEN** no session cookie
- **WHEN** someone reads `GET /audit-log`
- **THEN** the response is 401 problem details

### Requirement: The audit log can be filtered and paged

The audit log SHALL accept optional filters, combined with AND: `caseReference`
(a reference such as `PL-000005`), `actor` (a username) and `action` (an
action code), plus `before` (an entry ID; only older entries) and `limit`
(1–100, default 50). The response SHALL give `nextBefore`, the ID to ask for
the next page, or null when there is none. An invalid or unknown parameter
SHALL be refused with 400 problem details naming the field.

#### Scenario: B6 filters narrow the log

- **GIVEN** cases by Paolo Tan and Andrea Lim, one of them approved by Rina Aquino
- **WHEN** Test Admin filters by `actor=rina.aquino`, then by `action=REFERRAL_APPROVED`, then by that case's `caseReference`
- **THEN** each response holds only the matching entries

#### Scenario: B6 paging walks the log without gaps or repeats

- **GIVEN** at least five history entries
- **WHEN** Test Admin reads with `limit=2`, then with `before` set to each `nextBefore` until it is null
- **THEN** the pages together hold every entry exactly once, newest first, and the last page's `nextBefore` is null

#### Scenario: P4 an invalid filter is refused with a field error, never a 500

- **GIVEN** Test Admin is signed in
- **WHEN** they ask for `limit=0`, `limit=101`, `before=abc`, `before=99999999999999999999`, `caseReference=PL-` followed by 30 digits, an unknown parameter `foo=1`, and parameters named like built-in object members (`constructor`, `toString`, `hasOwnProperty`, `__proto__`)
- **THEN** each response is 400 problem details whose errors name the offending parameter

#### Scenario: B6 a filter that matches nothing is an empty page

- **GIVEN** Test Admin is signed in
- **WHEN** they filter by a case reference no case has
- **THEN** the response is 200 with no entries and `nextBefore` null

### Requirement: The console shows the audit log to the testing account

The console SHALL show an "Audit log" page to the testing account. Each row
gives the time, the actor's name and role, the case reference linking to the
case, the plain-language action with its code, and the status change. It
SHALL offer the case filter, the user and action filters as the console's
keyboard-usable choice lists, and a way to older entries, and SHALL say that
sign-ins and simulator switches are not recorded.

#### Scenario: B6 Test Admin reads the audit log in the console

- **GIVEN** Test Admin is signed in and cases have history
- **WHEN** they open "Audit log" from the menu
- **THEN** the page lists the newest entries with time, actor and role, a case link, the plain-language action and its code, and the from and to statuses

#### Scenario: B6 Test Admin filters the log in the console

- **GIVEN** Test Admin is on the audit log page
- **WHEN** they choose the user Rina Aquino and apply the filter
- **THEN** only Rina's entries are listed, and clearing the filter lists everything again

#### Scenario: P4 a mistyped filter in the console shows its field error

- **GIVEN** Test Admin is on the audit log page
- **WHEN** they filter by the case "12345"
- **THEN** the page keeps the filter form, shows the API's field error next to the Case filter, and lists no entries

#### Scenario: U2 an audit log that cannot load says so plainly

- **GIVEN** the API fails while Test Admin opens the audit log
- **WHEN** the page loads
- **THEN** it shows the plain "could not be loaded" message with the request ID, and no internals

#### Scenario: B6 the audit filters are the console's choice lists

- **GIVEN** Test Admin is on the audit log page
- **WHEN** they open the User filter by keyboard and choose Rina Aquino, then apply
- **THEN** the User and Action filters behave like every other choice list in the console, and the chosen user is sent with the form
