# Spec Delta: api-errors

## ADDED Requirements

### Requirement: Deliberate service failures are logged as warnings

A 503 the API raises on purpose, such as the e-signature service being
unavailable, SHALL be logged by the error handler as one warn line with the
request ID, method, route pattern, status and user ID, without a stack
trace. Any other 5xx SHALL still be logged at error level with the error's
name and stack lines but not its message. Neither line SHALL contain
personal data.

#### Scenario: P3 an e-signature outage is logged as a warning

- **GIVEN** the e-signature simulator is set to `outage` and Paolo Tan has an auto-approved case
- **WHEN** he records acceptance and gets 503
- **THEN** no error is logged, and the error handler's warn line has the request ID, the route pattern `/cases/:id/offer/acceptance` and his user ID, without a stack trace

#### Scenario: P3 an unexpected error is still logged as an error

- **GIVEN** a handler throws an unexpected error
- **WHEN** the API answers 500
- **THEN** the server log has one error line with the request ID, route pattern, the error's name and its stack lines, and not the error's message
