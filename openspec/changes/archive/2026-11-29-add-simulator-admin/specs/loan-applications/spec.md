# Spec Delta: loan-applications

## MODIFIED Requirements

### Requirement: Loan officers list their own applications

A loan officer SHALL be able to list the cases they created, newest first, with
each case's ID, reference, status, applicant name, amount in centavos, tenor
and creation time. Cases created by other officers SHALL NOT appear. The
testing account SHALL get every case in the same shape, newest first (A-68).
Approvers and loan operations SHALL get 403.

#### Scenario: A3 officer sees only their own cases, newest first

- **GIVEN** Paolo Tan created two cases and Andrea Lim created one
- **WHEN** Paolo lists his applications
- **THEN** the response is 200 with exactly his two cases, the most recent first, and a count of 2

#### Scenario: R4 other roles cannot list applications

- **GIVEN** Rina Aquino (approver) or Marco Bautista (loan operations) is signed in
- **WHEN** either asks for the application list
- **THEN** each response is 403 problem details

#### Scenario: R4 the testing account lists every case

- **GIVEN** Paolo Tan created two cases and Andrea Lim created one
- **WHEN** Test Admin lists the applications
- **THEN** the response is 200 with all three cases, the most recent first, and a count of 3
