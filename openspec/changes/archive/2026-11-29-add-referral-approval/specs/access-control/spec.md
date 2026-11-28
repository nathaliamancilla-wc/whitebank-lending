# Spec Delta

## MODIFIED Requirements

### Requirement: Routes require a session unless public

Every API route SHALL require a valid session, except routes explicitly marked
public: the health check, sign-in and sign-out.

#### Scenario: R6 protected route without a session is refused

- **GIVEN** no session cookie
- **WHEN** a client calls any queue endpoint, the current-user endpoint, the applicant list, any case endpoint (submit, list, read, run decision, recommend on a referral, approve or decline a recommended case, record the borrower's acceptance or decline, prepare, approve or reject a booking, retry a booking or a disbursement), or the simulator controls (read, set)
- **THEN** the response is 401 problem details

#### Scenario: R6 API docs are off unless enabled for local development

- **GIVEN** the API started without `ENABLE_API_DOCS=true`
- **WHEN** a client without a session requests `/docs` or `/docs-json`
- **THEN** each response is 404

#### Scenario: R6 public routes stay open

- **GIVEN** no session cookie
- **WHEN** a client calls the health check, signs in with valid credentials, or signs out
- **THEN** the responses are 200, 200 and 204, with no 401

### Requirement: Users see only the cases their role allows

A user SHALL be able to read a case only when their role allows it: a loan
officer sees the cases they created (A-53); loan operations see cases in
`APPROVED` or any later status of docs/domain.md §9 (A-28); an approver sees
every case in `PENDING_APPROVAL` and the cases they decided (A-48, A-49). A case the user may not see SHALL get 404 problem details with
the detail "Case not found.", the same as a case that does not exist, and
SHALL change nothing (approver actions: A-57).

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
