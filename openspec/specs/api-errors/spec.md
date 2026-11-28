# api-errors Specification

## Purpose

Gives every API response a traceable request ID and every error one predictable,
readable shape (RFC 9457 problem details), so users get understandable messages
and support can match a reported reference to a server log line.

## Requirements

### Requirement: Request ID on every response

The API SHALL attach an `x-request-id` header to every response. It SHALL reuse
a caller-supplied ID only when it is 8-64 characters of letters, digits and
hyphens, and SHALL generate a new ID otherwise.

#### Scenario: P2 safe caller-supplied request ID is reused

- **GIVEN** a request with header `x-request-id: trace-abcdef12`
- **WHEN** the API responds
- **THEN** the response header `x-request-id` is `trace-abcdef12`

#### Scenario: P2 unsafe caller-supplied request ID is replaced

- **GIVEN** a request with header `x-request-id: <script>`
- **WHEN** the API responds
- **THEN** the response header `x-request-id` is a newly generated ID, not `<script>`

### Requirement: Errors are problem details

Every error response SHALL use content type `application/problem+json` with
`type`, `title`, `status`, `detail`, `instance` and `requestId`.

#### Scenario: P3 unknown route returns problem details

- **GIVEN** the API is running
- **WHEN** a client calls a route that does not exist
- **THEN** the response is 404 with content type `application/problem+json`
- **AND** the body has `title` "Not found", the request path as `instance`, and the request ID

#### Scenario: P3 unexpected error reveals no internals

- **GIVEN** a handler throws an unexpected error
- **WHEN** the API responds
- **THEN** the response is 500 with a generic `detail` asking the user to quote the request ID
- **AND** the body contains no stack trace or internal error message

### Requirement: Invalid input is rejected with field errors

The API SHALL reject a request body that fails validation, or that contains
fields the endpoint does not declare, with HTTP 400 and an `errors` list of
`{ field, messages }`.

#### Scenario: P4 invalid body returns field-level errors

- **GIVEN** an endpoint that requires a body field
- **WHEN** a client sends the body without that field
- **THEN** the response is 400 problem details with an `errors` entry naming the field

#### Scenario: P4 undeclared fields are rejected

- **GIVEN** an endpoint with a declared request body
- **WHEN** a client sends an extra field the endpoint does not declare
- **THEN** the response is 400 and nothing is processed
