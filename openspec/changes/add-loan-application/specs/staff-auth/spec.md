# Spec Delta

## MODIFIED Requirements

### Requirement: Session expiry and sign-out

A session SHALL expire 1 hour after sign-in. Signing out SHALL clear the
session cookie and SHALL work even when the session has already expired. A
session token without a numeric expiry SHALL be refused, even when correctly
signed.

#### Scenario: R1 session lasts one hour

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
