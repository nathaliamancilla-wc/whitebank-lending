# Spec Delta: staff-auth

## MODIFIED Requirements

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

### Requirement: Current user

The system SHALL return the signed-in user's identity, role, authority (if
any) and landing queue to a request carrying a valid session, for every role.
The testing role has no queue: its landing queue SHALL be `null` (A-68).

#### Scenario: R1 current user returns identity and landing queue

- **GIVEN** Rina Aquino is signed in
- **WHEN** the console asks for the current user
- **THEN** the response shows display name "Rina Aquino", role approver, `authorityCentavos` 100000000 as a number, grades A–C, and landing queue "approvals"

#### Scenario: R1 no session means not signed in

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

### Requirement: Console sign-in and landing

The staff console SHALL show a sign-in page to anyone without a valid session,
and after sign-in SHALL take each user to their role's queue (the testing
account to Simulator controls, A-68), showing their name, role and a
sign-out control.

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

- **WHEN** someone opens the sign-in page
- **THEN** it lists the seeded demo accounts and states they are demo-only with synthetic data, with Test Admin listed apart from the staff as a testing account (A-67)

#### Scenario: R1 the testing account lands on Simulator controls

- **GIVEN** the sign-in page
- **WHEN** Test Admin signs in
- **THEN** they land on Simulator controls, and the header shows "Test Admin", the role "Test admin" and a sign-out control
