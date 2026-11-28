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

The staff console home page SHALL show whether the API is reachable, and SHALL
not fail when the API is down.

#### Scenario: P1 console reports the API as reachable

- **GIVEN** the API is running
- **WHEN** a user opens the staff console home page
- **THEN** the page shows "API reachable" with status ok

#### Scenario: P1 console reports the API as unreachable

- **GIVEN** the API is not running
- **WHEN** a user opens the staff console home page
- **THEN** the page still renders and shows that the API is unreachable
