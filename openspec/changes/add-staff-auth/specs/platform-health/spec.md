# Spec Delta

## MODIFIED Requirements

### Requirement: Console shows API reachability

The staff console sign-in page SHALL show whether the API is reachable, to
anyone, signed in or not, and SHALL not fail when the API is down. The console
home page no longer shows it.

#### Scenario: P1 console reports the API as reachable

- **GIVEN** the API is running
- **WHEN** anyone opens the staff console sign-in page
- **THEN** the page shows "API reachable" with status ok

#### Scenario: P1 console reports the API as unreachable

- **GIVEN** the API is not running
- **WHEN** anyone opens the staff console sign-in page
- **THEN** the page still renders, shows that the API is unreachable, and the sign-in form is disabled with a message to try again later

## ADDED Requirements

### Requirement: Console home page routes by session

The console home page SHALL send a signed-in user to their role's queue and
anyone else to the sign-in page.

#### Scenario: R1 home page routes by session

- **WHEN** someone opens the console home page
- **THEN** a signed-in user is sent to their role's queue and anyone else is sent to the sign-in page
