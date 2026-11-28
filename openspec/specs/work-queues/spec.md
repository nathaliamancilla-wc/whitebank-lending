# work-queues Specification

## Purpose

Gives each staff role one work queue where its cases appear: referrals for
loan officers, approvals for approvers, bookings for loan operations. Later
changes add the cases that fill each queue.

## Requirements

### Requirement: One queue per role

The system SHALL expose a referrals queue to loan officers, an approvals queue
to approvers and a bookings queue to loan operations. Each returns a list of
items and a count.

#### Scenario: R1 loan officer opens the referrals queue

- **GIVEN** Paolo Tan (loan officer) is signed in
- **WHEN** he opens the referrals queue
- **THEN** the response is 200 with an items list and a count

#### Scenario: R1 approver opens the approvals queue

- **GIVEN** Rina Aquino (approver) is signed in
- **WHEN** she opens the approvals queue
- **THEN** the response is 200 with an items list and a count

#### Scenario: R1 loan operations opens the bookings queue

- **GIVEN** Marco Bautista (loan operations) is signed in
- **WHEN** he opens the bookings queue
- **THEN** the response is 200 with an items list and a count

### Requirement: Empty queue is shown plainly

A queue with no cases in it SHALL return an empty list with count 0, and the
console SHALL show a plain "No cases in this queue yet" message rather than an
error.

#### Scenario: R1 empty queue shows a clear message

- **GIVEN** no cases are waiting in a role's queue
- **WHEN** that role opens its queue in the console
- **THEN** the page shows "No cases in this queue yet" and no error

### Requirement: Referrals queue lists the officer's referred cases

The referrals queue SHALL list the cases in status `REFERRED` that the
signed-in loan officer created, newest first, each with its ID, reference,
applicant name, amount in centavos, tenor and reason codes with their labels.
Referred cases of other officers SHALL NOT appear. The approvals and bookings
queues stay empty in this change.

#### Scenario: D4 a referred case appears in its officer's referrals queue

- **GIVEN** Paolo Tan submitted Joel Reyes, ₱200,000 for 36 months (referred) and Maria Santos, ₱150,000 for 24 months (approved), and Andrea Lim submitted Joel Reyes, ₱200,000 for 36 months (referred)
- **WHEN** Paolo opens the referrals queue
- **THEN** the response is 200 with exactly his referred case, its reason codes `SCORE_GREY_ZONE` and `THIN_FILE` with labels, and count 1

#### Scenario: D4 console referrals queue shows the case with its reasons

- **GIVEN** Paolo Tan has one referred case
- **WHEN** he opens the referrals queue in the console
- **THEN** the page lists that case's reference (linking to the case), applicant, amount in pesos and the plain-language labels of its reason codes
