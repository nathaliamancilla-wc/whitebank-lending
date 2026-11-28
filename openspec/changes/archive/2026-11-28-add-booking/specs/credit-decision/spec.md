# Spec Delta

## MODIFIED Requirements

### Requirement: Each decision is stored append-only with everything needed to replay it

Each decision SHALL be stored once, in the same transaction as the case's
status change and its history entry, with the inputs snapshot (application
fields, every provider response or failure, the as-of date), rule-set and
scorecard versions, each rule's result, DTI, score, grade, outcome, reason codes
and time. The database SHALL refuse any update, delete or truncation of
decision records.

#### Scenario: D8 the decision record holds inputs, versions and outcome

- **GIVEN** Paolo Tan submitted Joel Reyes, ₱200,000 for 36 months
- **WHEN** its decision record is read
- **THEN** it has rule-set version `ruleset-v1`, scorecard version `scorecard-v1`, the application amount, tenor, income and birth date, the bureau, AML and core responses marked simulated, the as-of date, each knockout's result, DTI, score 612, grade C, outcome refer and its reason codes

#### Scenario: D8 a decision record cannot be changed or deleted

- **GIVEN** a stored decision record
- **WHEN** a database session tries to update its outcome, and then to delete it
- **THEN** both statements fail with an error saying decision records are append-only, and the record is unchanged

#### Scenario: D8 decision records cannot be truncated

- **GIVEN** a stored decision record
- **WHEN** a database session truncates the decision record table
- **THEN** the statement fails with an error saying decision records are append-only, and the record is unchanged

#### Scenario: B6 the decision moves the case and is recorded in its history

- **GIVEN** Paolo Tan submits Maria Santos, ₱150,000 for 24 months
- **WHEN** the case's history is read
- **THEN** its second entry has actor Paolo Tan, action `DECISION_AUTO_APPROVED`, from `SUBMITTED` to `APPROVED`, and the same request ID as the first entry

#### Scenario: B6 a decision whose record cannot be stored changes nothing

- **GIVEN** a case in status `SUBMITTED`
- **WHEN** its decision is applied but the decision record cannot be written
- **THEN** the case is still `SUBMITTED`, with no new history entry and no decision record
