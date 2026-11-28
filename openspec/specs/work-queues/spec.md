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

Until cases exist, each queue SHALL return an empty list with count 0, and the
console SHALL show a plain "No cases in this queue yet" message rather than an
error.

#### Scenario: R1 empty queue shows a clear message

- **GIVEN** no cases exist
- **WHEN** any role opens its queue in the console
- **THEN** the page shows "No cases in this queue yet" and no error
