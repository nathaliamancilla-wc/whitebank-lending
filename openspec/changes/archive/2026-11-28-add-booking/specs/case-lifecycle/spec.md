# Spec Delta

## MODIFIED Requirements

### Requirement: History is append-only

History entries SHALL never be changed or removed, by the application or by a
direct database statement. The database SHALL refuse any update or delete of a
history entry, and any truncation of the history, including one cascaded from
the case table.

#### Scenario: B6 a history entry cannot be changed or deleted

- **GIVEN** a case with its creation history entry
- **WHEN** a database session tries to update that entry's actor, and then to delete the entry
- **THEN** both statements fail with an error saying the history is append-only, and the entry is unchanged

#### Scenario: B6 the history cannot be truncated

- **GIVEN** a case with its history entries
- **WHEN** a database session truncates the history table, and then truncates the case table with `CASCADE`
- **THEN** both statements fail with an error saying a table is append-only (the history, for the first), and the case and its history are unchanged

### Requirement: View a case with its history

A user allowed to see a case SHALL be able to read it: its ID, reference,
status, product and configuration version, applicant (ID, name, birth date),
amount, tenor and declared monthly income in centavos, creator, creation and
last-change times, its history oldest first, its latest decision (or none),
its offer and pre-booking checklist (or none before Approved), its booking
(maker, checker, outcome), loan account with schedule, disbursement (each or
none) and its booking attempts oldest first.

#### Scenario: A3 data and status are unchanged after a refresh

- **GIVEN** Paolo Tan created a case for Maria Santos, ₱150,000 for 24 months, income ₱85,000
- **WHEN** he reads that case again, including from a newly started API instance
- **THEN** every field equals what was returned when it was created, including status `APPROVED`, its two history entries (submitted, then decided) and its decision

#### Scenario: A3 a disbursed case reads the same after a restart

- **GIVEN** Paolo Tan's Maria Santos case was signed, prepared by Marco Bautista and approved by Ella Reyes, and is `DISBURSED`
- **WHEN** Marco reads it from a newly started API instance
- **THEN** its offer, booking, loan account, schedule, disbursement, attempts and history equal what the approval returned

#### Scenario: A3 console case page shows the same after a reload

- **GIVEN** Paolo Tan is on the detail page of his new case
- **WHEN** he reloads the page
- **THEN** it shows the same reference, applicant, amount in pesos, tenor, income, status, decision and history entries
