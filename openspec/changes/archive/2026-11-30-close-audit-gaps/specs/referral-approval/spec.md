# Spec Delta: referral-approval

## MODIFIED Requirements

### Requirement: A case without an approvable grade can only be declined

On a referred case whose decision has no grade A–C (no score after a provider
outage, or grade D or E), the officer SHALL only be able to recommend decline;
approve as requested or a counter-offer SHALL get 409 and change nothing
(A-45). An outage referral SHALL first be decidable again (X3, A-79); the
referral part SHALL say whether the case can be decided again.

#### Scenario: V2 an outage referral without a score can only be recommended for decline

- **GIVEN** the bureau simulator was set to `outage` when Paolo Tan submitted Maria Santos, ₱150,000 for 24 months, so it was referred with `BUREAU_UNAVAILABLE` and no score
- **WHEN** Paolo recommends approve as requested, then a counter-offer of 10000000 centavos over 24 months with a reason and rationale, then decline with reason code `OTHER` and a rationale
- **THEN** the first two responses are 409 problem details and change nothing, and the decline returns 200 with status `PENDING_APPROVAL`

#### Scenario: V2 a grade E referral can only be recommended for decline

- **GIVEN** the KYC/AML simulator was set to `outage` when Paolo Tan submitted Bea Flores, ₱50,000 for 12 months, so it was referred with score 530, grade E
- **WHEN** Paolo recommends approve as requested
- **THEN** the response is 409 problem details and the case is still `REFERRED`, and its referral part shows the grade is not approvable

#### Scenario: X3 the referral part says when a case can be decided again

- **GIVEN** an outage referral for Maria Santos with no recommendation, the same case after Paolo Tan recommended decline, and Joel Reyes's normal referral
- **WHEN** each case is read
- **THEN** only the first case's referral part says it can be decided again
