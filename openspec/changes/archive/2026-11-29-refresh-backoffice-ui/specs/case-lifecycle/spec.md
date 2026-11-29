# Spec Delta: case-lifecycle

## MODIFIED Requirements

### Requirement: View a case with its history

A user allowed to see a case SHALL be able to read it: ID, reference,
status, product and configuration version, applicant (ID, name, birth date),
amount, tenor and declared monthly income in centavos, creator, creation
and change times, history oldest first, and each of these or none: latest
decision, referral part, offer and pre-booking checklist (none before
Approved), booking (maker, checker, outcome), loan account with schedule,
disbursement, and booking attempts oldest first.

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
