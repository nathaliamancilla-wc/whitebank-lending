## MODIFIED Requirements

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
