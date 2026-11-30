# credit-decision Specification

## Purpose

Decides every submitted personal loan application automatically, by a
deterministic and versioned rule set and scorecard (docs/domain.md §5), and
keeps a replayable, append-only record of each decision so Credit Risk can
explain and reproduce it.

## Requirements

### Requirement: Knockouts run first and a score never overrides them

The decision SHALL evaluate the knockouts of docs/domain.md §5.2 before any
score: age at the application date outside 21–65, a sanctions match, a current
default, and DTI above 60%. Any knockout that fails SHALL auto-decline the case
with its reason code, and the case SHALL NOT be scored (score and grade empty).

#### Scenario: D1 a sanctions hit auto-declines without a score

- **GIVEN** Paolo Tan is signed in and all simulators answer normally
- **WHEN** he submits Ramon Cruz, ₱50,000 for 12 months, income ₱60,000
- **THEN** the case is `AUTO_DECLINED` with reason code `SANCTIONS_MATCH`, and its decision has no score and no grade

#### Scenario: D2 age outside 21 to 65 is a knockout

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits Lito Garcia (67 on the application date), ₱80,000 for 24 months, income ₱40,000
- **THEN** the case is `AUTO_DECLINED` with reason code `AGE_OUT_OF_RANGE` and no score
- **AND** the engine treats ages 21 and 65 as inside the range and 20 and 66 as outside

#### Scenario: D9 DTI above 60 percent is a knockout

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits Nico Ramos, ₱100,000 for 24 months, income ₱35,000 (DTI 67.9%)
- **THEN** the case is `AUTO_DECLINED` with reason code `DTI_ABOVE_CAP` and no score

#### Scenario: D1 an existing default is a knockout, whatever the score would be

- **GIVEN** decision inputs that would score 746 (grade A) but whose bureau report shows a current default
- **WHEN** the engine decides
- **THEN** the outcome is auto-decline with reason code `EXISTING_DEFAULT`, and score and grade are empty

### Requirement: DTI uses the grade C installment as an exact fraction

DTI SHALL be (bureau monthly obligations + the add-on installment at the grade
C rate of 160 basis points per month) ÷ declared monthly income, computed and
compared as an exact fraction of integer centavos, never a rounded percentage
or a float.

#### Scenario: D9 DTI values match docs/domain.md section 4

- **GIVEN** the seeded applicants' declared incomes and bureau obligations
- **WHEN** the engine computes DTI for Maria Santos ₱150,000/24, Joel Reyes ₱200,000/36, Bea Flores ₱50,000/12, Nico Ramos ₱100,000/24 and Maria Santos ₱400,000/24
- **THEN** the DTI shown to one decimal place is 16.1%, 27.2%, 46.6%, 67.9% and 33.0%, and comparisons against 25%, 35%, 40%, 45% and 60% use the exact fraction

### Requirement: Scorecard v1 gives a deterministic score and grade

A case that passes every knockout and has all provider data SHALL be scored by
scorecard v1 (docs/domain.md §5.3): start at 560, add the factor points,
clamp to 450–820, and grade A ≥ 740, B ≥ 700, C ≥ 600, D ≥ 560, else E.

#### Scenario: D3 seeded applicants score as docs/domain.md section 4 says

- **GIVEN** all simulators answer normally
- **WHEN** Maria Santos ₱150,000/24, Joel Reyes ₱200,000/36, Bea Flores ₱50,000/12 and Maria Santos ₱400,000/24 are decided
- **THEN** their scores and grades are 746 A, 612 C, 530 E and 726 B

#### Scenario: D3 scores are clamped

- **GIVEN** scorecard v1's clamp rule (its own factors give totals from 475 to 768, so the clamp guards later versions)
- **WHEN** raw totals of 449, 450, 820 and 821 are clamped
- **THEN** the results are 450, 450, 820 and 820

### Requirement: The outcome follows the precedence of docs/domain.md section 5.5

After knockouts, the decision SHALL refer when a provider is unavailable, then
auto-decline a score below 600, then refer a score of 600–699 or any referral
trigger (thin or no bureau file, DTI above 40%, amount above ₱300,000), and
otherwise auto-approve. A refer or decline SHALL list every applicable reason
code. An approved case moves to `APPROVED`, a referred one to `REFERRED`, a
declined one to `AUTO_DECLINED`.

#### Scenario: D3 good score, no trigger, amount within the limit auto-approves

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits Maria Santos, ₱150,000 for 24 months, income ₱85,000
- **THEN** the case is `APPROVED`, its decision outcome is auto-approve with score 746 and grade A, and it has no reason codes

#### Scenario: D4 grey-zone score with a thin file refers

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits Joel Reyes, ₱200,000 for 36 months, income ₱45,000
- **THEN** the case is `REFERRED` with reason codes `SCORE_GREY_ZONE` and `THIN_FILE`, score 612, grade C

#### Scenario: D5 a score below 600 auto-declines with its negative factors

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits Bea Flores, ₱50,000 for 12 months, income ₱30,000
- **THEN** the case is `AUTO_DECLINED` with reason codes `SCORE_BELOW_THRESHOLD`, `HIGH_DTI` and `RECENT_MISSED_PAYMENT`, score 530, grade E

#### Scenario: D6 a good score above the auto-approval limit refers

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits Maria Santos, ₱400,000 for 24 months, income ₱85,000
- **THEN** the case is `REFERRED` with exactly the reason code `AMOUNT_ABOVE_AUTO_LIMIT`, score 726, grade B

#### Scenario: D9 DTI above 40 percent refers

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits Maria Santos, ₱300,000 for 12 months, income ₱85,000 (DTI 40.9%, score 701)
- **THEN** the case is `REFERRED` with exactly the reason code `DTI_ABOVE_40`

#### Scenario: D4 no bureau file refers

- **GIVEN** decision inputs whose bureau answered with no file for the applicant and that would otherwise score 700 or more
- **WHEN** the engine decides
- **THEN** the outcome is refer and the reason codes include `NO_BUREAU_FILE`

### Requirement: A provider failure refers and never declines

When the bureau, KYC/AML or core simulator is unavailable (outage, timeout or
malformed reply), the decision SHALL refer the case with `BUREAU_UNAVAILABLE`,
`AML_UNAVAILABLE` or `CORE_UNAVAILABLE` for each unavailable provider, followed
by every referral trigger that can still be evaluated, unless a knockout that
can still be evaluated fails, which declines first. A provider failure SHALL
never decline. Without bureau or core data the case is not scored.

#### Scenario: X1 bureau outage or timeout refers, not declines

- **GIVEN** the bureau simulator is set to `outage`, and separately to `timeout`, and separately to `malformed`
- **WHEN** Paolo Tan submits Maria Santos, ₱150,000 for 24 months, income ₱85,000 each time
- **THEN** each case is `REFERRED` with exactly the reason code `BUREAU_UNAVAILABLE`, no score, and the response arrives within 5 seconds

#### Scenario: X1 AML or core outage refers with its own reason

- **GIVEN** the KYC/AML simulator is set to `outage`, and separately the core simulator is
- **WHEN** Paolo Tan submits Maria Santos, ₱150,000 for 24 months, income ₱85,000
- **THEN** the cases are `REFERRED` with `AML_UNAVAILABLE` and `CORE_UNAVAILABLE` respectively

#### Scenario: X1 an outage referral keeps the triggers that can still be checked

- **GIVEN** decision inputs with one provider unavailable
- **WHEN** the engine decides Maria Santos ₱400,000/24 with the bureau unavailable, Joel Reyes ₱200,000/36 with KYC/AML unavailable, and Bea Flores ₱50,000/12 with KYC/AML unavailable
- **THEN** the outcomes are refer with `BUREAU_UNAVAILABLE`, `AMOUNT_ABOVE_AUTO_LIMIT`; refer with `AML_UNAVAILABLE`, `SCORE_GREY_ZONE`, `THIN_FILE` (score 612); and refer with `AML_UNAVAILABLE`, `DTI_ABOVE_40` (score 530, not declined)

#### Scenario: X1 a knockout that can still be checked declines despite an outage

- **GIVEN** the bureau simulator is set to `outage`
- **WHEN** Paolo Tan submits Lito Garcia (67), and separately Ramon Cruz (sanctions match, AML answering)
- **THEN** both cases are `AUTO_DECLINED`, with `AGE_OUT_OF_RANGE` and `SANCTIONS_MATCH` respectively

#### Scenario: X1 a sanctions check that cannot run refers

- **GIVEN** the KYC/AML simulator is set to `timeout`
- **WHEN** Paolo Tan submits Ramon Cruz, ₱50,000 for 12 months, income ₱60,000
- **THEN** the case is `REFERRED` with reason code `AML_UNAVAILABLE`, not declined

### Requirement: Every decline and referral has readable reason codes

Every decline and referral SHALL carry at least one reason code, and every
reason code SHALL have a plain-language label returned with it, for example
`THIN_FILE` with "Thin bureau file: too little credit history to score
confidently".

#### Scenario: D7 reason codes come with labels

- **GIVEN** a referred case (Joel Reyes) and a declined case (Bea Flores)
- **WHEN** Paolo Tan reads each case
- **THEN** each decision lists at least one reason code, and every code has a non-empty label that is not the code itself

#### Scenario: D7 every reason code the engine can produce has a label

- **GIVEN** the full list of reason codes of rule set v1 and scorecard v1
- **WHEN** their labels are looked up
- **THEN** every code has a distinct, non-empty plain-language label

#### Scenario: D7 console shows the decision with labels

- **GIVEN** Paolo Tan opens a referred case in the console
- **WHEN** the page loads
- **THEN** it shows the outcome, the score and grade, and each reason code's label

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

### Requirement: Replaying a stored decision reproduces it

Re-running the engine on a stored record's inputs with its stored versions
SHALL give the identical outcome, score, grade, rule results and reason codes.
The engine SHALL be a pure function of its inputs: no clock, randomness, I/O
or AI.

#### Scenario: D8 replay gives the identical result

- **GIVEN** stored decisions for Maria Santos, Joel Reyes, Bea Flores, Ramon Cruz, Lito Garcia, Nico Ramos and a bureau-outage referral
- **WHEN** each record is replayed
- **THEN** every replayed result equals the stored one field for field

### Requirement: Run decision re-runs a case still in Submitted

The loan officer who created a case SHALL be able to run the decision again
on it while it is still `SUBMITTED` (for example after an unexpected error),
which decides it exactly as on submit. On a case in any other status it SHALL
answer 409 and change nothing. The API SHALL check the creator itself (A-54):
any other loan officer gets 404 "Case not found.", other roles get 403.

#### Scenario: D8 run decision decides a case left in Submitted

- **GIVEN** Paolo Tan's case for Maria Santos, ₱150,000 for 24 months, is still `SUBMITTED` with no decision
- **WHEN** he runs the decision on it
- **THEN** the response is 200 with the case `APPROVED`, one decision record and a `DECISION_AUTO_APPROVED` history entry

#### Scenario: A1 an unexpected decision error leaves the case Submitted

- **GIVEN** the decision step fails with an unexpected error (not a provider failure) while Paolo Tan submits Maria Santos, ₱150,000 for 24 months
- **WHEN** the response arrives
- **THEN** it is 201 with the case as it is stored (`SUBMITTED`, one history entry, no decision), the server log has an error line with the request ID and no applicant name, birth date, income or amount, and running the decision afterwards approves it

#### Scenario: B7 running the decision on a decided case is a conflict

- **GIVEN** Paolo Tan's case is already `APPROVED`
- **WHEN** he runs the decision on it again
- **THEN** the response is 409 problem details titled "Conflict", and the case, its history and its decision records are unchanged

#### Scenario: R4 only the creating officer can run the decision

- **GIVEN** Paolo Tan's case is still `SUBMITTED`
- **WHEN** Andrea Lim (loan officer) and Rina Aquino (approver) each try to run its decision
- **THEN** Andrea gets 404 "Case not found.", Rina gets 403, and the case is still `SUBMITTED`

### Requirement: A decided case shows the provider data its decision used

The case view's decision SHALL show what each simulated provider returned for
that decision, read from the stored inputs snapshot: the bureau's file depth,
monthly obligations in centavos, existing-default and recent-missed-payment
flags; the KYC/AML sanctions result; and the core's years as customer and
stable salary inflow. A provider that was unavailable SHALL show no data. The
data SHALL be labelled simulated.

#### Scenario: D8 Joel's referral shows the bureau, screening and core data

- **GIVEN** Paolo Tan submitted Joel Reyes, ₱200,000 for 36 months, income ₱45,000, and it was referred
- **WHEN** he reads the case
- **THEN** its decision's provider data shows a `THIN` bureau file with 350000 centavos of monthly obligations, no existing default and no recent missed payment, no sanctions match, and 2 years as a customer without a stable salary inflow, marked simulated

#### Scenario: X1 an unavailable provider shows no data

- **GIVEN** the bureau simulator is set to outage and Paolo Tan submits Maria Santos, ₱150,000 for 24 months
- **WHEN** he reads the referred case
- **THEN** its decision's bureau data is absent and marked unavailable, while the KYC/AML and core data are shown

#### Scenario: V1 the console shows the provider data, labelled simulated

- **GIVEN** Paolo Tan opens his referred Joel Reyes case in the console
- **WHEN** the page loads
- **THEN** the decision's Providers list shows, under each provider, what it returned ("Thin file", "₱3,500.00 a month in obligations", "No sanctions match", "2 years as a customer"), next to the label "Simulated provider data"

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

### Requirement: The seeded applicants straddle the age boundary

The seed SHALL include applicants under 21 and one aged exactly 21, so the age
knockout can be shown on both sides of its boundary. An applicant under 21
SHALL be declined on age even with a profile that would otherwise score well.

#### Scenario: D2 applicants under 21 are knocked out before any score

- **GIVEN** all simulators answer normally
- **WHEN** Kyla Mendoza (19) applies for ₱30,000 over 12 months, and Paul Villanueva (20) for ₱50,000 over 12 months
- **THEN** both cases are auto-declined with only `AGE_OUT_OF_RANGE`, and neither is scored

#### Scenario: D3 an applicant aged exactly 21 is scored and approved

- **GIVEN** all simulators answer normally
- **WHEN** Ana Dizon (21) applies for ₱60,000 over 12 months with a declared monthly income of ₱40,000
- **THEN** the age rule passes, the score is 713 with grade B, and the case is auto-approved
