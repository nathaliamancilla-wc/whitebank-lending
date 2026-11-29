# Spec Delta: access-control

## ADDED Requirements

### Requirement: The testing account reads every case and acts on none

The testing account (role `TEST_ADMIN`, A-65) SHALL be able to read every
case, in any status, and SHALL get 403 problem details from every case action
(creating a case, the applicant list, run decision, recommendation, approval
or decline, borrower answer, booking preparation, check, rejection and
retries), changing nothing (A-66).

#### Scenario: R4 the testing account reads every case and acts on none

- **GIVEN** Paolo Tan has a Submitted case and a referred case, and Marco Bautista has prepared a booking on a third case
- **WHEN** Test Admin reads each case, then tries to list the applicants, create a case, run the decision, recommend, approve the referral, record the borrower's acceptance, prepare a booking and approve the booking
- **THEN** each read answers 200 with the case, every other request answers 403 problem details, no case is created, and no case's status, history or records change
