# Spec Delta: credit-decision

## MODIFIED Requirements

### Requirement: Each decision is stored append-only with everything needed to replay it

Each decision run SHALL be stored once, in the same transaction as the case's
status change and its history entry, with the inputs snapshot (application
fields, every provider response or failure, the as-of date), rule-set and
scorecard versions, each rule's result, DTI, score, grade, outcome, reason codes
and time. A case decided again (X3) SHALL keep every earlier record. The
database SHALL refuse any update, delete or truncation of decision records.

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

## ADDED Requirements

### Requirement: An outage referral can be decided again

The officer who created a `REFERRED` case SHALL be able to decide it again
when its latest decision has `BUREAU_UNAVAILABLE`, `AML_UNAVAILABLE` or
`CORE_UNAVAILABLE` and no recommendation exists. The engine SHALL run with new
provider answers, the stored application fields and as-of date, and the current
versions. A new record SHALL be stored and the case moved with its history
entry in one transaction. Otherwise 409, nothing changes.

#### Scenario: X3 deciding again after the bureau is back approves

- **GIVEN** the bureau simulator was set to `outage` when Paolo Tan submitted Maria Santos, ₱150,000 for 24 months, so the case is `REFERRED` with `BUREAU_UNAVAILABLE` and no score, and the bureau is now set back to `none`
- **WHEN** Paolo decides the case again
- **THEN** the response is 200 with status `APPROVED` and a decision `AUTO_APPROVED`, score 746, grade A
- **AND** the case has two decision records, the first unchanged (`REFERRED`, `BUREAU_UNAVAILABLE`), and its last history entry is Paolo's `DECISION_RERUN_AUTO_APPROVED` from `REFERRED` to `APPROVED`
- **AND** the case shows the first decision under its earlier decisions, has no referral part, is no longer in Paolo's referrals queue, and its offer is 15000000 centavos over 24 months at 120 basis points (grade A)

#### Scenario: X3 a provider that is still down refers again

- **GIVEN** an outage referral for Maria Santos, ₱150,000 for 24 months, and the bureau simulator still set to `outage`
- **WHEN** Paolo Tan decides the case again
- **THEN** the response is 200 with status `REFERRED` and reason code `BUREAU_UNAVAILABLE`, the case has two decision records, its last history entry is `DECISION_RERUN_REFERRED` from `REFERRED` to `REFERRED`, and it can still be decided again
- **AND** it is never declined because of the outage

#### Scenario: X3 a knockout found on the new answers declines

- **GIVEN** the KYC/AML simulator was set to `timeout` when Paolo Tan submitted Ramon Cruz, ₱50,000 for 12 months, income ₱60,000, so the case is `REFERRED` with `AML_UNAVAILABLE`, and the simulator is now back to `none`
- **WHEN** Paolo decides the case again
- **THEN** the response is 200 with status `AUTO_DECLINED`, reason code `SANCTIONS_MATCH` and no score, and the last history entry is `DECISION_RERUN_AUTO_DECLINED` from `REFERRED` to `AUTO_DECLINED`

#### Scenario: X3 a score below 600 found on the new answers declines

- **GIVEN** the bureau simulator was set to `outage` when Paolo Tan submitted Bea Flores, ₱50,000 for 12 months, income ₱30,000, and is now back to `none`
- **WHEN** Paolo decides the case again
- **THEN** the response is 200 with status `AUTO_DECLINED`, score 530, grade E and reason codes `SCORE_BELOW_THRESHOLD`, `HIGH_DTI`, `RECENT_MISSED_PAYMENT`

#### Scenario: X3 a normal referral found on the new answers goes to review

- **GIVEN** the bureau simulator was set to `outage` when Paolo Tan submitted Joel Reyes, ₱200,000 for 36 months, income ₱45,000, and is now back to `none`
- **WHEN** Paolo decides the case again
- **THEN** the response is 200 with status `REFERRED`, score 612, grade C and reason codes `SCORE_GREY_ZONE`, `THIN_FILE`; the case can no longer be decided again; its grade is approvable; and Paolo's counter-offer recommendation on it is accepted

#### Scenario: B7 deciding again outside an unrecommended outage referral is a conflict

- **GIVEN** Joel Reyes's normal referral (no provider was unavailable), an outage referral that Paolo Tan has already recommended for decline, an `APPROVED` case and a `SUBMITTED` case, all created by Paolo
- **WHEN** Paolo decides each of them again
- **THEN** each response is 409 problem details titled "Conflict", and each case's status, history and decision records are unchanged

#### Scenario: R4 only the creating officer can decide a case again

- **GIVEN** Paolo Tan's outage referral for Maria Santos
- **WHEN** Andrea Lim (loan officer), Rina Aquino (approver), Marco Bautista (loan operations) and Test Admin each try to decide it again
- **THEN** Andrea gets 404 "Case not found.", the others get 403, and the case is unchanged

#### Scenario: B7 two attempts to decide again at once apply once

- **GIVEN** Paolo Tan's outage referral for Maria Santos with the bureau back to `none`
- **WHEN** he sends two decide-again requests at the same time
- **THEN** one answers 200 with status `APPROVED`, the other 409, and the case has exactly two decision records and one `DECISION_RERUN_AUTO_APPROVED` history entry

#### Scenario: B6 a rerun whose history entry fails changes nothing

- **GIVEN** Paolo Tan's outage referral for Maria Santos with the bureau back to `none`
- **WHEN** he decides it again but the history entry cannot be written
- **THEN** the case is still `REFERRED` with one decision record and no new history entry

### Requirement: A case shows its replay check and earlier decisions

The case view SHALL say, for its latest decision, whether re-running the
stored inputs through the stored rule-set and scorecard versions gives the
identical outcome, score, grade, DTI, rule results and reason codes. It SHALL
also list the case's earlier decisions, oldest first, each with its outcome,
reason codes and labels, versions and time.

#### Scenario: D8 the case shows an identical replay

- **GIVEN** Paolo Tan submitted Maria Santos, ₱150,000 for 24 months, and Joel Reyes, ₱200,000 for 36 months
- **WHEN** each case is read
- **THEN** each decision reports its replay as identical, and neither case lists earlier decisions

#### Scenario: D8 a decided-again case lists its earlier decision

- **GIVEN** Paolo Tan's outage referral for Maria Santos was decided again and approved
- **WHEN** the case is read
- **THEN** its decision is `AUTO_APPROVED` with an identical replay, and its earlier decisions list exactly one entry: `REFERRED` with `BUREAU_UNAVAILABLE`, `ruleset-v1`, `scorecard-v1`
