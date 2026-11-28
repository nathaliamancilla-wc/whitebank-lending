# Spec Delta

## ADDED Requirements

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
