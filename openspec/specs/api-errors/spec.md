# api-errors Specification

## Purpose

Gives every API response a traceable request ID and every error one predictable,
readable shape (RFC 9457 problem details), so users get understandable messages
and support can match a reported reference to a server log line.

## Requirements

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
`{ field, messages }`. A body in a content type the endpoint does not accept
gets 415 instead, and a body the requirements below refuse before validation
gets their fixed answer.

#### Scenario: P4 invalid body returns field-level errors

- **GIVEN** an endpoint that requires a body field
- **WHEN** a client sends the body without that field
- **THEN** the response is 400 problem details with an `errors` entry naming the field

#### Scenario: P4 undeclared fields are rejected

- **GIVEN** an endpoint with a declared request body
- **WHEN** a client sends an extra field the endpoint does not declare
- **THEN** the response is 400 and nothing is processed

### Requirement: Unsupported content type is rejected

An endpoint that accepts only certain content types SHALL answer any other
content type, or a missing one, with 415 problem details titled "Unsupported
content type" and the detail "This endpoint accepts JSON only. Send the
request with Content-Type: application/json.", before validating the body.

#### Scenario: P4 non-JSON body to a JSON-only endpoint gets 415

- **GIVEN** the sign-in endpoint, which accepts JSON only
- **WHEN** a client sends `username=a&password=b&role=X` form-encoded
- **THEN** the response is 415 problem details with that title and detail, not 400

### Requirement: Unreadable request bodies get a plain answer

A request body the API cannot read (not valid JSON, over the 100 KB limit, or
in an unsupported character set or content encoding) SHALL get 400, 413 or 415
problem details with a fixed detail that never repeats the parser's message or
any part of the body. It SHALL NOT be answered with 500 or logged as a server
error.

#### Scenario: P4 malformed JSON gets a plain 400

- **GIVEN** the sign-in endpoint
- **WHEN** a client sends `{"username":` with `Content-Type: application/json`
- **THEN** the response is 400 problem details with the detail "The request body could not be read. Send valid JSON." and no parser message

#### Scenario: P4 oversized body gets 413

- **GIVEN** the sign-in endpoint
- **WHEN** a client sends a JSON body larger than 100 KB
- **THEN** the response is 413 problem details titled "Request too large" with the detail "The request body is too large.", and no error is logged

### Requirement: Deeply nested request bodies are refused

A JSON request body nested more than 32 levels deep (objects and arrays inside
one another; the top-level object or array is level 1) SHALL get 400 problem
details with the fixed detail "The request body is nested too deeply.", before
any guard or validation runs. It SHALL NOT be answered with 500 or logged as a
server error. A body nested 32 levels or fewer is validated as usual.

#### Scenario: P4 deeply nested body gets a plain 400

- **GIVEN** the sign-in endpoint
- **WHEN** a client sends a JSON body under 100 KB whose objects are nested 10,000 levels deep
- **THEN** the response is 400 problem details with the detail "The request body is nested too deeply.", and no error is logged

#### Scenario: P4 a body at the nesting limit is validated as usual

- **GIVEN** the sign-in endpoint
- **WHEN** a client sends a JSON body nested exactly 32 levels deep through an undeclared field
- **THEN** the response is the usual 400 with an `errors` entry naming that field, not the nesting detail

### Requirement: Null characters in request bodies are refused

A JSON request body containing the null character (U+0000, the `\u0000`
escape) in any string value or field name, at any nesting level, SHALL get 400
problem details with the fixed detail "The request body must not contain null
characters." before any guard or validation runs, never 500 or an error log.
A body also nested too deeply gets the nesting detail instead.

#### Scenario: P4 null character in a body field gets a plain 400

- **GIVEN** the sign-in endpoint
- **WHEN** a client sends a JSON body whose username contains a null character
- **THEN** the response is 400 problem details with the detail "The request body must not contain null characters.", no session cookie is set, and no error is logged

#### Scenario: P4 null character anywhere in the body is refused

- **GIVEN** the sign-in endpoint
- **WHEN** a client sends a JSON body with a null character in the password, in the name of an undeclared field, or in a string nested inside an undeclared field
- **THEN** each response is 400 problem details with that detail and no `errors` list

### Requirement: Request IDs are generated by the API

The API SHALL generate a new request ID for every request and attach it as the
`x-request-id` response header; this is the ID in error bodies, log lines and
history. A caller-supplied `x-request-id` of 8–64 letters, digits and hyphens
SHALL be echoed as `x-client-request-id` and never used as the request ID; any
other caller value SHALL be ignored.

#### Scenario: P2 safe caller-supplied request ID is echoed, not reused

- **GIVEN** a request with header `x-request-id: trace-abcdef12`
- **WHEN** the API responds
- **THEN** the response header `x-request-id` is a newly generated ID, not `trace-abcdef12`, and the header `x-client-request-id` is `trace-abcdef12`

#### Scenario: P2 unsafe caller-supplied request ID is ignored

- **GIVEN** a request with header `x-request-id: <script>`
- **WHEN** the API responds
- **THEN** the response header `x-request-id` is a newly generated ID, and there is no `x-client-request-id` header

### Requirement: Reserved field names in request bodies are refused

A JSON request body with a field named `__proto__`, `constructor` or
`prototype`, at any nesting level, SHALL get 400 problem details with the fixed
detail "The request body contains a field name that is not allowed." before
any guard or validation runs, and SHALL change nothing. The null-character and
nesting checks keep their own answers when they also apply.

#### Scenario: P4 reserved field name in a body is refused

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits an otherwise valid application with an extra `"__proto__": {"status": "APPROVED"}`, then with `"constructor": {"prototype": {"x": 1}}`, then with a nested `{"applicant": {"prototype": 1}}` field
- **THEN** each response is 400 problem details with that detail and no `errors` list, and no case is saved

### Requirement: Request bodies must be JSON objects

A JSON request body that is an array SHALL get a fixed 400 problem details
answer with the detail "The request body must be a JSON object." before any
guard or validation runs, and SHALL change nothing. The nesting,
null-character and reserved-name checks keep their own answers when they also
apply.

#### Scenario: P4 an array body is refused before validation

- **GIVEN** a case awaiting approval, and a booking awaiting its check
- **WHEN** Rina Aquino approves the case with the JSON body `[]`, Ella Reyes approves the booking with `[]` and then with `[{"x":1}]`, and Paolo Tan submits an application with `[]`
- **THEN** each response is 400 problem details with the detail "The request body must be a JSON object.", and neither case changes and no case is created

#### Scenario: P4 an empty object is still accepted where no input is taken

- **GIVEN** a case awaiting approval
- **WHEN** Rina Aquino approves it with the JSON body `{}`
- **THEN** the response is 200 with status `APPROVED`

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

#### Scenario: P3 an error message over several lines is not logged

- **GIVEN** a case read throws an unexpected error whose message has a second line such as `DETAIL: Key (applicant_id)=(…)`
- **WHEN** the API answers 500
- **THEN** the response has the generic detail, and the error line has the request ID, the route pattern `/cases/:id` and the error's name, and none of the message's lines
