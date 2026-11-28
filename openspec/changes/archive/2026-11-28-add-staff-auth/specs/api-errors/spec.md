# Spec Delta

## MODIFIED Requirements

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
