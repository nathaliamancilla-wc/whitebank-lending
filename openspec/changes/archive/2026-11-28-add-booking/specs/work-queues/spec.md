# Spec Delta

## MODIFIED Requirements

### Requirement: Referrals queue lists the officer's referred cases

The referrals queue SHALL list the cases in status `REFERRED` that the
signed-in loan officer created, newest first, each with its ID, reference,
applicant name, amount in centavos, tenor and reason codes with their labels.
Referred cases of other officers SHALL NOT appear. The approvals queue stays
empty until the referral-approval change.

#### Scenario: D4 a referred case appears in its officer's referrals queue

- **GIVEN** Paolo Tan submitted Joel Reyes, ₱200,000 for 36 months (referred) and Maria Santos, ₱150,000 for 24 months (approved), and Andrea Lim submitted Joel Reyes, ₱200,000 for 36 months (referred)
- **WHEN** Paolo opens the referrals queue
- **THEN** the response is 200 with exactly his referred case, its reason codes `SCORE_GREY_ZONE` and `THIN_FILE` with labels, and count 1

#### Scenario: D4 console referrals queue shows the case with its reasons

- **GIVEN** Paolo Tan has one referred case
- **WHEN** he opens the referrals queue in the console
- **THEN** the page lists that case's reference (linking to the case), applicant, amount in pesos and the plain-language labels of its reason codes

## ADDED Requirements

### Requirement: Bookings queue lists the cases loan operations act on

The bookings queue SHALL list every case in `SIGNED` (stage "ready to
prepare"), `PENDING_BOOKING_CHECK` ("awaiting check", with the maker) and
`BOOKING_FAILED` or `DISBURSEMENT_FAILED` ("exception"), newest change first,
each with ID, reference, status, stage, applicant name, amount in centavos and
tenor. Other statuses SHALL NOT appear.

#### Scenario: B2 the bookings queue shows each stage

- **GIVEN** four auto-approved cases: one signed, one prepared by Marco Bautista, one whose booking failed on a core outage, and one not yet signed; and a fifth that is disbursed
- **WHEN** Ella Reyes opens the bookings queue
- **THEN** the response is 200 with count 3: the signed case with stage ready to prepare, the prepared case with stage awaiting check and Marco as maker, and the failed case with stage exception and status `BOOKING_FAILED`; the unsigned and disbursed cases are absent

#### Scenario: X2 console shows the exception queue

- **GIVEN** a case whose booking failed on a core timeout
- **WHEN** Marco Bautista opens the bookings queue in the console
- **THEN** the page shows sections "Ready to prepare", "Awaiting check" and "Exceptions", and the failed case is listed under "Exceptions" with status Booking failed and a link to the case
