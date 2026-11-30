# staff-auth Specification

## Purpose

Lets seeded WhiteBank staff prove who they are, hold a time-limited session,
see their own identity and role, and end the session, so every action in the
console can be attributed to a real user.

## Requirements

### Requirement: Seeded staff accounts

The system SHALL provide the six seeded staff accounts in docs/domain.md §2,
each with a username, display name, one role (loan officer, approver or loan
operations), and for approvers an authority amount in centavos and allowed
grades, plus one seeded testing account, `test.admin` ("Test Admin", role
`TEST_ADMIN`, no authority or grades; A-65). Passwords SHALL be stored only as
one-way hashes.

#### Scenario: R1 every seeded user can sign in with their role

- **GIVEN** a freshly reset and seeded database
- **WHEN** each of the seven seeded users signs in with the demo password
- **THEN** each sign-in succeeds and returns the role in docs/domain.md §2: Paolo Tan and Andrea Lim loan officers, Rina Aquino (authority 100000000 centavos) and Jose Santos (authority 20000000 centavos) approvers, Marco Bautista and Ella Reyes loan operations, and Test Admin the testing role `TEST_ADMIN` with no authority

#### Scenario: R1 passwords are never stored or returned in plain text

- **GIVEN** a seeded user
- **WHEN** any API response about that user is returned, and when the stored account is inspected
- **THEN** no response contains a password or password hash, and the stored value is a one-way hash, not the demo password

### Requirement: Sign in with username and password

The system SHALL accept a username (case-insensitive) and password and, when
they match an account, start a session delivered as a cookie that page scripts
cannot read. Sign-in attempts SHALL be limited to 5 per minute per username,
whatever address they come from.

#### Scenario: R1 valid credentials start a session

- **GIVEN** the seeded user `paolo.tan`
- **WHEN** they sign in with the correct password
- **THEN** the response is 200 with their display name, role and landing queue
- **AND** a session cookie is set that is HttpOnly and SameSite=Lax

#### Scenario: R1 username is not case-sensitive

- **GIVEN** the seeded user `paolo.tan`
- **WHEN** they sign in as `Paolo.Tan` with the correct password
- **THEN** the sign-in succeeds as `paolo.tan`

#### Scenario: R1 wrong password is rejected without revealing which part was wrong

- **GIVEN** the seeded user `paolo.tan`
- **WHEN** they sign in with a wrong password
- **THEN** the response is 401 problem details with the detail "Username or password is incorrect."
- **AND** no session cookie is set

#### Scenario: R1 unknown username gets the same answer as a wrong password

- **GIVEN** no account named `nobody`
- **WHEN** someone signs in as `nobody`
- **THEN** the response is identical to the wrong-password response (401, same detail)

#### Scenario: R1 incomplete sign-in request is rejected

- **GIVEN** the seeded staff users exist and nobody is signed in
- **WHEN** someone signs in with the password missing, the password empty, the password longer than 72 bytes, the username missing, or the username not a string
- **THEN** each response is 400 problem details with a field-level error for that field, never a server error

#### Scenario: R1 identity fields in the sign-in body are rejected

- **GIVEN** the seeded staff users exist and nobody is signed in
- **WHEN** someone signs in with an extra `role` field in the body
- **THEN** the response is 400 problem details and no session is started

#### Scenario: R1 repeated sign-in attempts are throttled before credentials are checked

- **GIVEN** 5 sign-in attempts for `paolo.tan` from one browser within one minute
- **WHEN** a sixth attempt for `paolo.tan` arrives from that browser, even with the correct password
- **THEN** the response is 429 problem details (status 429, title "Too many requests", request ID) and no session cookie is set

#### Scenario: R1 username variants share one sign-in limit

- **GIVEN** 5 failed sign-in attempts from one browser using `" paolo.tan"`, `"Paolo.Tan"` and `"paolo.tan "`
- **WHEN** a sixth attempt for `paolo.tan` arrives from that browser
- **THEN** the response is 429 problem details

#### Scenario: R1 a forwarded address cannot reset the sign-in limit

- **GIVEN** 5 failed sign-in attempts for `paolo.tan`, each sending a different made-up `X-Forwarded-For` address
- **WHEN** a sixth attempt for `paolo.tan` arrives
- **THEN** the response is 429 problem details

#### Scenario: R1 different users signing in from one browser are not throttled together

- **GIVEN** all six seeded staff users (every account but Test Admin) sign in once each from the same browser within one minute
- **WHEN** the sixth user signs in
- **THEN** the sign-in succeeds

### Requirement: Sign-in and sign-out require JSON requests

Sign-in and sign-out SHALL require `Content-Type: application/json` (sign-out
sends an empty JSON object). A request with any other content type, or none,
SHALL get 415 problem details titled "Unsupported content type" (detail as in
the api-errors spec), so a plain
HTML form on another site cannot sign a user in or out.

#### Scenario: R1 sign-in and sign-out reject non-JSON requests

- **GIVEN** the seeded staff users exist
- **WHEN** sign-in or sign-out is sent form-encoded, as plain text, as multipart, or with no content type
- **THEN** each response is 415 problem details titled "Unsupported content type" and no session cookie is set or cleared

#### Scenario: R1 console sign-out really ends the session

- **GIVEN** a signed-in user in the console
- **WHEN** they use the sign-out control
- **THEN** the console sends a JSON sign-out request and goes to the sign-in page only after a 204; any other response shows an error and keeps them on the page

### Requirement: Current user

The system SHALL return the signed-in user's identity, role, authority (if
any) and landing queue to a request carrying a valid session, for every role.
The testing role has no queue: its landing queue SHALL be `null` (A-68).

#### Scenario: R1 current user returns identity and landing queue

- **GIVEN** Rina Aquino is signed in
- **WHEN** the console asks for the current user
- **THEN** the response shows display name "Rina Aquino", role approver, `authorityCentavos` 100000000 as a number, grades A–C, and landing queue "approvals"

#### Scenario: R1 no session means not signed in

- **GIVEN** a client that has not signed in
- **WHEN** a request for the current user carries no session cookie
- **THEN** the response is 401 problem details

#### Scenario: R1 a changed role takes effect at once

- **GIVEN** a signed-in user whose role is then changed in the system
- **WHEN** their existing session is used
- **THEN** the response reflects the new role, not the role they signed in with

#### Scenario: R1 session of a removed user is refused

- **GIVEN** a signed-in user whose account is then removed
- **WHEN** their existing session is used on the current-user endpoint or a queue
- **THEN** the response is 401 problem details

#### Scenario: R1 the testing account has no landing queue

- **GIVEN** Test Admin is signed in
- **WHEN** the console asks for the current user
- **THEN** the response shows display name "Test Admin", role `TEST_ADMIN`, `authorityCentavos` null and landing queue null

### Requirement: Session expiry and sign-out

A session SHALL expire 1 hour after sign-in. Signing out SHALL clear the
session cookie and SHALL work even when the session has already expired. A
session token without a numeric expiry SHALL be refused, even when correctly
signed.

#### Scenario: R1 session lasts one hour

- **GIVEN** a seeded staff user who is not signed in
- **WHEN** a user signs in
- **THEN** the session cookie expires 3600 seconds after sign-in, and the session itself is valid for exactly 3600 seconds from issue

#### Scenario: R1 expired session is refused

- **GIVEN** a session issued more than 1 hour ago
- **WHEN** it is used on any protected route
- **THEN** the response is 401 problem details

#### Scenario: R1 tampered session is refused

- **GIVEN** a session cookie whose contents were altered
- **WHEN** it is used on any protected route
- **THEN** the response is 401 problem details

#### Scenario: R1 session without an expiry is refused

- **GIVEN** a session token signed with the real secret whose `exp` claim is missing, and another whose `exp` is the string "9999999999"
- **WHEN** each is used on the current-user endpoint
- **THEN** each response is 401 problem details

#### Scenario: R1 sign-out clears the session

- **GIVEN** a signed-in user
- **WHEN** they sign out
- **THEN** the response is 204, the session cookie is cleared, and the next request for the current user returns 401

#### Scenario: R1 sign-out with an expired session still succeeds

- **GIVEN** a browser holding an expired session cookie
- **WHEN** it signs out
- **THEN** the response is 204 and the cookie is cleared

### Requirement: Console sign-in and landing

The staff console SHALL show a sign-in page to anyone without a valid session,
and after sign-in SHALL take each user to their role's queue (the testing
account to Simulator controls, A-68), showing their name, role and a
sign-out control. The page's heading SHALL read "Sign in to Lending
Ops". Choosing a listed demo account SHALL fill in its username and, when
the console is configured with the demo password, that password (A-81).

#### Scenario: R1 each role lands on its own queue

- **GIVEN** the sign-in page
- **WHEN** a loan officer, an approver and a loan operations user each sign in
- **THEN** they land on the referrals, approvals and bookings queue respectively
- **AND** the header shows the signed-in user's display name, role and a sign-out control

#### Scenario: R1 signed-out visitor is sent to sign-in

- **GIVEN** no session cookie
- **WHEN** someone opens any console page other than sign-in
- **THEN** they are redirected to the sign-in page

#### Scenario: R1 expired session in the console is sent to sign-in

- **GIVEN** a browser holding an expired session cookie
- **WHEN** it opens a console page and the API answers 401
- **THEN** the user is redirected to the sign-in page with the message "Your session has expired. Please sign in again."

#### Scenario: R1 demo accounts are labelled

- **GIVEN** the API is reachable and nobody is signed in
- **WHEN** someone opens the sign-in page
- **THEN** the heading reads "Sign in to Lending Ops", and the page lists the seeded demo accounts and states they are demo-only with synthetic data, with Test Admin listed apart from the staff as a testing account (A-67)

#### Scenario: R1 choosing a demo account fills in its username and the demo password

- **GIVEN** the console is configured with the demo password and the API is reachable
- **WHEN** someone opens "Demo accounts" and chooses Rina Aquino
- **THEN** the dialog closes, the username field holds "rina.aquino" and the password field holds the demo password, so "Sign in" signs her in

#### Scenario: R1 without a configured demo password only the username is filled

- **GIVEN** the console has no demo password configured
- **WHEN** someone chooses a demo account
- **THEN** the username is filled in, the password field stays empty, and the dialog says the demo password is not set

#### Scenario: R1 the testing account lands on Simulator controls

- **GIVEN** the sign-in page
- **WHEN** Test Admin signs in
- **THEN** they land on Simulator controls, and the header shows "Test Admin", the role "Test admin" and a sign-out control
