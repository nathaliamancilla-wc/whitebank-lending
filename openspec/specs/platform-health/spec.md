# platform-health Specification

## Purpose

Lets operators and the deployment platform check that the API is up, without
signing in, and lets the staff console show whether it can reach the API.

## Requirements

### Requirement: Unauthenticated health check

The API SHALL answer `GET /health` with HTTP 200 and a JSON body containing
`status: "ok"`, the service name and the current time, without requiring sign-in.

#### Scenario: P1 health check returns ok

- **GIVEN** the API is running
- **WHEN** a client calls `GET /health` with no credentials
- **THEN** the response is 200 with `status` "ok" and `service` "whitebank-lending-api"
- **AND** the response carries an `x-request-id` header

### Requirement: Console shows API reachability

The staff console sign-in page SHALL tell anyone, signed in or not, when the
API is unreachable, and SHALL not fail when the API is down. While the API is
reachable the page shows no status line (A-62), so the form is the focus. The
console home page no longer shows it.

#### Scenario: P1 console reports the API as reachable

- **GIVEN** the API is running
- **WHEN** anyone opens the staff console sign-in page
- **THEN** the page shows no API status or warning and the sign-in form is enabled

#### Scenario: P1 console reports the API as unreachable

- **GIVEN** the API is not running
- **WHEN** anyone opens the staff console sign-in page
- **THEN** the page still renders, shows that the API is unreachable, and the sign-in form is disabled with a message to try again later

### Requirement: Console home page routes by session

The console home page SHALL send a signed-in user to their role's queue and
anyone else to the sign-in page.

#### Scenario: R1 home page routes by session

- **GIVEN** one browser with a valid session and one without
- **WHEN** someone opens the console home page
- **THEN** a signed-in user is sent to their role's queue and anyone else is sent to the sign-in page
