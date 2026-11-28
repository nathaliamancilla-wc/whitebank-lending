# Spec Delta

## MODIFIED Requirements

### Requirement: Every status change is recorded in the history

Creating a case and every later status change SHALL write one history entry in
the same transaction as the change, recording the acting user and their role,
the action, the status before (none for creation) and after, the time and the
request ID the API generated for the request. If the entry cannot be written,
the change SHALL NOT happen.

#### Scenario: B6 creating a case writes the first history entry

- **GIVEN** Paolo Tan submits a valid application with header `x-request-id: trace-create-0001`
- **WHEN** the case's history is read
- **THEN** its first entry has actor Paolo Tan, role loan officer, action `APPLICATION_SUBMITTED`, no previous status, new status `SUBMITTED`, a timestamp, and the request ID from the response's `x-request-id` header, which is not `trace-create-0001`
- **AND** no history entry anywhere stores `trace-create-0001`

#### Scenario: B6 a change whose history entry fails is rolled back

- **GIVEN** a case in status `SUBMITTED`
- **WHEN** a transition to `REFERRED` is attempted whose history entry cannot be written (its actor is not a staff user)
- **THEN** the attempt fails, the case is still `SUBMITTED`, and its history is unchanged

### Requirement: View a case with its history

A user allowed to see a case SHALL be able to read it: its ID, reference,
status, product and configuration version, applicant (ID, name, birth date),
amount, tenor and declared monthly income in centavos, creator, creation and
last-change times, its history oldest first, and its latest decision (or none).

#### Scenario: A3 data and status are unchanged after a refresh

- **GIVEN** Paolo Tan created a case for Maria Santos, ₱150,000 for 24 months, income ₱85,000
- **WHEN** he reads that case again, including from a newly started API instance
- **THEN** every field equals what was returned when it was created, including status `APPROVED`, its two history entries (submitted, then decided) and its decision

#### Scenario: A3 console case page shows the same after a reload

- **GIVEN** Paolo Tan is on the detail page of his new case
- **WHEN** he reloads the page
- **THEN** it shows the same reference, applicant, amount in pesos, tenor, income, status, decision and history entries
