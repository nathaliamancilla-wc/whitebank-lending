# Spec Delta: access-control

## MODIFIED Requirements

### Requirement: Users see only the cases their role allows

A user SHALL read a case only when their role allows it: a loan officer the
cases they created (A-53); loan operations cases in `APPROVED` or later
(docs/domain.md §9, A-28); an approver every case in `PENDING_APPROVAL` and
those they decided (A-48, A-49); the testing account every case (A-66). Any
other case SHALL get 404 problem details "Case not found.", the same as a
missing case, and change nothing (approver actions: A-57).

#### Scenario: R4 officer opens their own case

- **GIVEN** Paolo Tan created a case
- **WHEN** he requests it
- **THEN** the response is 200 with the case

#### Scenario: R4 another officer cannot see the case

- **GIVEN** Paolo Tan created a case
- **WHEN** Andrea Lim (loan officer) requests it
- **THEN** the response is 404 problem details with the detail "Case not found."
- **AND** it is identical in status, title and detail to the response for a case ID that does not exist

#### Scenario: R4 approver and operations cannot see a Submitted case

- **GIVEN** Paolo Tan created a case in status `SUBMITTED`
- **WHEN** Rina Aquino (approver) and Marco Bautista (loan operations) each request it
- **THEN** each response is 404 problem details with the detail "Case not found."

#### Scenario: R4 operations see an approved case but not a referred or declined one

- **GIVEN** Paolo Tan has an auto-approved case (Maria Santos, ₱150,000, 24 months), a referred case (Joel Reyes, ₱200,000, 36 months) and an auto-declined case (Ramon Cruz, ₱50,000, 12 months)
- **WHEN** Marco Bautista (loan operations) requests each, and Rina Aquino (approver) requests the approved one
- **THEN** Marco gets 200 for the approved case and 404 "Case not found." for the referred and declined ones, and Rina gets 404 for the approved one

#### Scenario: R4 approvers see a case once it awaits approval, not before

- **GIVEN** Paolo Tan's referred Joel Reyes case, not yet recommended
- **WHEN** Rina Aquino and Jose Santos request it, then Paolo recommends approve as requested and they request it again
- **THEN** both get 404 "Case not found." before the recommendation and 200 after it

#### Scenario: R4 an approver keeps sight of the cases they decided

- **GIVEN** two cases awaiting approval: Rina Aquino approves one and declines the other
- **WHEN** Rina and Jose Santos each request both
- **THEN** Rina gets 200 for both, and Jose gets 404 "Case not found." for both

#### Scenario: R4 a refused case read changes nothing

- **GIVEN** a case Andrea Lim may not see
- **WHEN** she requests it and is refused
- **THEN** the case's status, fields and history are unchanged

#### Scenario: R4 console shows not found for a case outside the user's role

- **GIVEN** Andrea Lim is signed in to the console
- **WHEN** she opens the address of Paolo Tan's case
- **THEN** the page says the case was not found and shows none of its data

## ADDED Requirements

### Requirement: The testing account reads every case and acts on none

The testing account (role `TEST_ADMIN`, A-65) SHALL be able to read every
case, in any status, and SHALL get 403 problem details from every case action
(creating a case, the applicant list, the queues, run decision, recommendation,
approval or decline, borrower answer, booking preparation, check, rejection
and retries), changing nothing (A-66). Booking actions SHALL also check the
role in the service, not only the route.

#### Scenario: R4 the testing account reads every case and acts on none

- **GIVEN** Paolo Tan has a Submitted case and a referred case, and Marco Bautista has prepared a booking on a third case
- **WHEN** Test Admin reads each case, then tries to list the applicants and the three queues, create a case, run the decision, recommend, approve or decline the referral, record the borrower's acceptance or decline, prepare, approve or reject a booking, and retry a booking or a disbursement
- **THEN** each read answers 200 with the case, every other request answers 403 problem details, no case is created, and no case's status, history, decision, referral, offer, booking or attempt records change
