# Spec Delta: platform-health

## MODIFIED Requirements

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
