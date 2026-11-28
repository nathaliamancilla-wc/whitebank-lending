# Spec Delta

## MODIFIED Requirements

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
