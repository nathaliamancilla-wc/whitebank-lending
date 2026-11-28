# Spec Delta

## ADDED Requirements

### Requirement: Users see only the cases their role allows

A user SHALL be able to read a case only when their role allows it. In this
change: a loan officer sees the cases they created; approvers and loan
operations see no case in status `SUBMITTED`. A case the user may not see
SHALL get 404 problem details with the detail "Case not found.", the same as a
case that does not exist, and SHALL change nothing.

#### Scenario: R4 officer opens their own case

- **GIVEN** Paolo Tan created a case
- **WHEN** he requests it
- **THEN** the response is 200 with the case

#### Scenario: R4 another officer cannot see the case

- **GIVEN** Paolo Tan created a case
- **WHEN** Andrea Lim (loan officer) requests it
- **THEN** the response is 404 problem details with the detail "Case not found."
- **AND** it is identical in status, title and detail to the response for a case ID that does not exist

#### Scenario: R4 approver and operations cannot see a Submitted case

- **GIVEN** Paolo Tan created a case in status `SUBMITTED`
- **WHEN** Rina Aquino (approver) and Marco Bautista (loan operations) each request it
- **THEN** each response is 404 problem details with the detail "Case not found."

#### Scenario: R4 a refused case read changes nothing

- **GIVEN** a case Andrea Lim may not see
- **WHEN** she requests it and is refused
- **THEN** the case's status, fields and history are unchanged

#### Scenario: R4 console shows not found for a case outside the user's role

- **GIVEN** Andrea Lim is signed in to the console
- **WHEN** she opens the address of Paolo Tan's case
- **THEN** the page says the case was not found and shows none of its data

### Requirement: Refused case reads are logged without personal data

When a user is refused a case that exists but that their role does not allow,
the server log SHALL get one warn line with the request ID, method, route
pattern, user ID and case ID, and no applicant name, birth date, income or
amount. The response SHALL stay identical to the response for a missing case.

#### Scenario: R6 refused case read is traceable

- **GIVEN** Andrea Lim is refused Paolo Tan's case with 404
- **WHEN** support looks up the request ID from the error body
- **THEN** the server log has one warn line with that request ID, the route pattern `/cases/:id`, Andrea's user ID and the case ID, and none of the applicant's name, birth date, income or amount
- **AND** a request for a case ID that does not exist writes no such line
