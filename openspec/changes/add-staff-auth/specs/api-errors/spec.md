# Spec Delta

## MODIFIED Requirements

### Requirement: Invalid input is rejected with field errors

The API SHALL reject a request body that fails validation, or that contains
fields the endpoint does not declare, with HTTP 400 and an `errors` list of
`{ field, messages }`. This applies to bodies sent in a content type the
endpoint accepts; a body in a content type the endpoint does not accept is
rejected with 415 before validation.

#### Scenario: P4 invalid body returns field-level errors

- **GIVEN** an endpoint that requires a body field
- **WHEN** a client sends the body without that field
- **THEN** the response is 400 problem details with an `errors` entry naming the field

#### Scenario: P4 undeclared fields are rejected

- **GIVEN** an endpoint with a declared request body
- **WHEN** a client sends an extra field the endpoint does not declare
- **THEN** the response is 400 and nothing is processed

## ADDED Requirements

### Requirement: Unsupported content type is rejected

An endpoint that accepts only certain content types SHALL answer any other
content type, or a missing one, with 415 problem details titled "Unsupported
content type" and the detail "This endpoint accepts JSON only. Send the
request with Content-Type: application/json.", before validating the body.

#### Scenario: P4 non-JSON body to a JSON-only endpoint gets 415

- **GIVEN** the sign-in endpoint, which accepts JSON only
- **WHEN** a client sends `username=a&password=b&role=X` form-encoded
- **THEN** the response is 415 problem details with that title and detail, not 400
