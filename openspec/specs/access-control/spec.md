# access-control Specification

## Purpose

Guarantees that every API route is closed unless it is explicitly opened, that
only the roles a route names can use it, and that identity comes only from the
session, so role boundaries hold even when the console is bypassed.

## Requirements

### Requirement: Routes require a session unless public

Every API route SHALL require a valid session, except routes explicitly marked
public: the health check, sign-in and sign-out.

#### Scenario: R6 protected route without a session is refused

- **GIVEN** no session cookie
- **WHEN** a client calls any queue endpoint, the current-user endpoint, the applicant list, any case endpoint (submit, list, read, run decision, recommend on a referral, approve or decline a recommended case, record the borrower's acceptance or decline, prepare, approve or reject a booking, retry a booking or a disbursement), or the simulator controls (read, set)
- **THEN** the response is 401 problem details

#### Scenario: R6 API docs are off unless enabled for local development

- **GIVEN** the API started without `ENABLE_API_DOCS=true`
- **WHEN** a client without a session requests `/docs` or `/docs-json`
- **THEN** each response is 404

#### Scenario: R6 public routes stay open

- **GIVEN** no session cookie
- **WHEN** a client calls the health check, signs in with valid credentials, or signs out
- **THEN** the responses are 200, 200 and 204, with no 401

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

### Requirement: Identity comes only from the session

The acting user and role SHALL be taken from the session alone. Identity or
role values sent in a request body, query string or custom header SHALL be
ignored or rejected, never trusted.

#### Scenario: R6 role sent by the client is not trusted

- **GIVEN** Paolo Tan (loan officer) is signed in
- **WHEN** he calls the approvals queue with a header, and again with a query parameter, claiming the approver role
- **THEN** each response is still 403 problem details

### Requirement: General request limit is per signed-in user

The general limit of 100 requests per minute SHALL be counted per signed-in
user per route. The health check and sign-out SHALL be exempt from it. Requests
without a valid session to a protected route share a count per route (they are
refused with 401 anyway). Sign-in keeps its own per-username limit.

#### Scenario: R6 one user cannot use up another user's request limit

- **GIVEN** Paolo Tan has made 100 requests to the referrals queue within one minute and is now refused with 429
- **WHEN** Andrea Lim, another loan officer, opens the same referrals queue in that minute
- **THEN** her request succeeds

#### Scenario: R6 health check and sign-out are never rate limited

- **GIVEN** the general limit of 100 requests per minute is in force
- **WHEN** a client without a session makes 150 health checks and 150 sign-outs within one minute
- **THEN** every health check returns 200 and every sign-out returns 204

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

### Requirement: Users see only the cases their role allows

A user SHALL read a case only when their role allows it: a loan officer the
cases they created (A-53); loan operations cases in `APPROVED` or later
(docs/domain.md §9, A-28); an approver every case in `PENDING_APPROVAL` and
those they decided (A-48, A-49); the testing account every case (A-66). Any
other case SHALL get 404 problem details "Case not found.", the same as a
missing case, and change nothing (approver actions: A-57).

#### Scenario: R4 officer opens their own case

- **GIVEN** Paolo Tan created a case
- **WHEN** he requests it
- **THEN** the response is 200 with the case

#### Scenario: R4 another officer cannot see the case

- **GIVEN** Paolo Tan created a case
- **WHEN** Andrea Lim (loan officer) requests it
- **THEN** the response is 404 problem details with the detail "Case not found."
- **AND** it is identical in status, title and detail to the response for a case ID that does not exist

#### Scenario: R4 approver and operations cannot see a Submitted case

- **GIVEN** Paolo Tan created a case in status `SUBMITTED`
- **WHEN** Rina Aquino (approver) and Marco Bautista (loan operations) each request it
- **THEN** each response is 404 problem details with the detail "Case not found."

#### Scenario: R4 operations see an approved case but not a referred or declined one

- **GIVEN** Paolo Tan has an auto-approved case (Maria Santos, ₱150,000, 24 months), a referred case (Joel Reyes, ₱200,000, 36 months) and an auto-declined case (Ramon Cruz, ₱50,000, 12 months)
- **WHEN** Marco Bautista (loan operations) requests each, and Rina Aquino (approver) requests the approved one
- **THEN** Marco gets 200 for the approved case and 404 "Case not found." for the referred and declined ones, and Rina gets 404 for the approved one

#### Scenario: R4 approvers see a case once it awaits approval, not before

- **GIVEN** Paolo Tan's referred Joel Reyes case, not yet recommended
- **WHEN** Rina Aquino and Jose Santos request it, then Paolo recommends approve as requested and they request it again
- **THEN** both get 404 "Case not found." before the recommendation and 200 after it

#### Scenario: R4 an approver keeps sight of the cases they decided

- **GIVEN** two cases awaiting approval: Rina Aquino approves one and declines the other
- **WHEN** Rina and Jose Santos each request both
- **THEN** Rina gets 200 for both, and Jose gets 404 "Case not found." for both

#### Scenario: R4 a refused case read changes nothing

- **GIVEN** a case Andrea Lim may not see
- **WHEN** she requests it and is refused
- **THEN** the case's status, fields and history are unchanged

#### Scenario: R4 console shows not found for a case outside the user's role

- **GIVEN** Andrea Lim is signed in to the console
- **WHEN** she opens the address of Paolo Tan's case
- **THEN** the page says the case was not found and shows none of its data

### Requirement: Refused case reads are logged without personal data

When a user is refused a case that exists but that their role does not allow,
the server log SHALL get one warn line with the request ID, method, route
pattern, user ID and case ID, and no applicant name, birth date, income or
amount. The response SHALL stay identical to the response for a missing case.

#### Scenario: R6 refused case read is traceable

- **GIVEN** Andrea Lim is refused Paolo Tan's case with 404
- **WHEN** support looks up the request ID from the error body
- **THEN** the server log has one warn line with that request ID, the route pattern `/cases/:id`, Andrea's user ID and the case ID, and none of the applicant's name, birth date, income or amount
- **AND** a request for a case ID that does not exist writes no such line

### Requirement: The testing account reads every case and acts on none

The testing account (role `TEST_ADMIN`, A-65) SHALL be able to read every
case, in any status, and SHALL get 403 problem details from every case action
(creating a case, the applicant list, the queues, run decision, recommendation,
approval or decline, borrower answer, booking preparation, check, rejection
and retries), changing nothing (A-66). Booking actions SHALL also check the
role in the service, not only the route.

#### Scenario: R4 the testing account reads every case and acts on none

- **GIVEN** Paolo Tan has a Submitted case and a referred case, and Marco Bautista has prepared a booking on a third case
- **WHEN** Test Admin reads each case, then tries to list the applicants and the three queues, create a case, run the decision, recommend, approve or decline the referral, record the borrower's acceptance or decline, prepare, approve or reject a booking, and retry a booking or a disbursement
- **THEN** each read answers 200 with the case, every other request answers 403 problem details, no case is created, and no case's status, history, decision, referral, offer, booking or attempt records change
