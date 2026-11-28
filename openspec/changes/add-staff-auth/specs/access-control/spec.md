# Spec Delta

## Purpose

Guarantees that every API route is closed unless it is explicitly opened, that
only the roles a route names can use it, and that identity comes only from the
session, so role boundaries hold even when the console is bypassed.

## ADDED Requirements

### Requirement: Routes require a session unless public

Every API route SHALL require a valid session, except routes explicitly marked
public: the health check, sign-in and sign-out.

#### Scenario: R6 protected route without a session is refused

- **GIVEN** no session cookie
- **WHEN** a client calls any queue endpoint or the current-user endpoint
- **THEN** the response is 401 problem details

#### Scenario: R6 API docs are off unless enabled for local development

- **GIVEN** the API started without `ENABLE_API_DOCS=true`
- **WHEN** a client without a session requests `/docs` or `/docs-json`
- **THEN** each response is 404

#### Scenario: R6 public routes stay open

- **GIVEN** no session cookie
- **WHEN** a client calls the health check, sign-in or sign-out
- **THEN** the request is processed without a 401

### Requirement: Routes must declare their roles

Every protected route SHALL declare the roles allowed to call it. A route that
declares no roles SHALL refuse every signed-in user with 403.

#### Scenario: R6 route without declared roles refuses everyone

- **GIVEN** a protected route that declares no roles
- **WHEN** any signed-in user of any role calls it
- **THEN** the response is 403 problem details

#### Scenario: R6 every registered route is public or declares roles

- **GIVEN** the API with all its modules loaded
- **WHEN** the list of registered routes is inspected
- **THEN** every route is either marked public or declares at least one role

### Requirement: Role mismatch is refused

A signed-in user whose role is not among a route's declared roles SHALL receive
403 problem details with the detail "Your role does not allow this action.".

#### Scenario: R4 loan officer cannot open the approvals queue

- **GIVEN** Paolo Tan (loan officer) is signed in
- **WHEN** he calls the approvals queue endpoint directly
- **THEN** the response is 403 problem details

#### Scenario: R4 approver cannot open the bookings queue

- **GIVEN** Rina Aquino (approver) is signed in
- **WHEN** she calls the bookings queue endpoint directly
- **THEN** the response is 403 problem details

#### Scenario: R4 loan operations cannot open the referrals queue

- **GIVEN** Marco Bautista (loan operations) is signed in
- **WHEN** he calls the referrals queue endpoint directly
- **THEN** the response is 403 problem details

### Requirement: Auth routes accept JSON only

Sign-in and sign-out SHALL accept only `application/json` request bodies, so a
plain HTML form on another site cannot sign a user in or out.

#### Scenario: R6 auth routes reject cross-site form posts

- **WHEN** a form-encoded request is sent to sign-in or sign-out
- **THEN** the response is 415 problem details and no session cookie is set or cleared

### Requirement: Identity comes only from the session

The acting user and role SHALL be taken from the session alone. Identity or
role values sent in a request body, query string or custom header SHALL be
ignored or rejected, never trusted.

#### Scenario: R6 role sent by the client is not trusted

- **GIVEN** Paolo Tan (loan officer) is signed in
- **WHEN** he calls the approvals queue with a header, and again with a query parameter, claiming the approver role
- **THEN** each response is still 403 problem details

### Requirement: Refusals are logged without personal data

Every 401, 403 and 429 SHALL be written to the server log with the request ID,
the method, the matched route pattern (not the raw URL or query string), and the
user ID if known. The log SHALL NOT contain passwords, tokens, cookies,
submitted usernames, display names or other personal data.

#### Scenario: R6 refused request is traceable

- **GIVEN** a loan officer is refused with 403
- **WHEN** support looks up the request ID from the error body
- **THEN** the server log has a line with that request ID, the route pattern and the user ID, and no password, token, display name or query string

#### Scenario: R6 failed sign-in log omits the submitted username

- **GIVEN** someone signs in as `paolo.tan` with a wrong password
- **WHEN** the 401 is logged
- **THEN** the log line has the request ID and route pattern but neither `paolo.tan` nor the submitted password

#### Scenario: R6 throttled sign-in is logged

- **GIVEN** a sign-in attempt is refused with 429
- **WHEN** the refusal is logged
- **THEN** the log line has the request ID and route pattern and does not contain the submitted username
