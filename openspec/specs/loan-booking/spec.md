# loan-booking Specification

## Purpose

Books a signed loan in the simulated core bank exactly once, under
maker-checker control, with a schedule that reconciles to the centavo, then
disburses it exactly once, and recovers from core or disbursement failures by
an explicit retry that can never create a duplicate.

## Requirements

### Requirement: The pre-booking checklist reflects the stored records

A case in `APPROVED` or a later status SHALL show a pre-booking checklist of
three items, each with whether it passes as the API sees it: decision or
approval complete (an automated approval, or an approver's approval of a
referral), offer accepted, documents signed. Each item SHALL be computed from
the stored decision, approval and signature records, never from the request.

#### Scenario: B1 a signed case passes every checklist item

- **GIVEN** Paolo Tan's auto-approved Maria Santos case, ₱150,000 for 24 months, which the simulated borrower accepted and signed
- **WHEN** Marco Bautista (loan operations) reads the case
- **THEN** its checklist shows "Decision or approval complete", "Offer accepted" and "Documents signed", each passing

#### Scenario: B1 an unsigned case fails the signature items

- **GIVEN** Paolo Tan's auto-approved case that the borrower has not answered yet
- **WHEN** Marco Bautista reads it
- **THEN** its checklist shows the decision item passing and "Offer accepted" and "Documents signed" not passing

#### Scenario: B1 an approved referral passes the decision item

- **GIVEN** Joel Reyes's referral approved by Rina Aquino as a counter-offer of ₱120,000 for 36 months, then accepted and signed
- **WHEN** Marco Bautista reads the case and prepares its booking, confirming all three items
- **THEN** every checklist item passes and the response is 200 with status `PENDING_BOOKING_CHECK`

### Requirement: A loan operations user prepares the booking

A loan operations user (the maker) SHALL be able to prepare the booking of a
`SIGNED` case by confirming each checklist item. The API SHALL re-check the
items itself, then move the case to `PENDING_BOOKING_CHECK` with one history
entry `BOOKING_PREPARED` and store the maker and the checklist with the
booking, in one transaction. The response is 200 with the case.

#### Scenario: B1 the maker prepares a signed case

- **GIVEN** Paolo Tan's signed Maria Santos case
- **WHEN** Marco Bautista prepares the booking, confirming all three checklist items
- **THEN** the response is 200 with status `PENDING_BOOKING_CHECK`, the booking shows Marco as maker with the three confirmed items, and the newest history entry has actor Marco, role loan operations, action `BOOKING_PREPARED`, from `SIGNED`

#### Scenario: B1 an unconfirmed checklist item is refused

- **GIVEN** Paolo Tan's signed case
- **WHEN** Marco Bautista prepares the booking with `documentsSigned` false, and again with the checklist missing
- **THEN** each response is 400 problem details with an `errors` entry naming the unconfirmed field (`checklist.documentsSigned`, then `checklist`), and the case is still `SIGNED` with no new history

#### Scenario: B1 a case that is not signed cannot be prepared

- **GIVEN** Paolo Tan's auto-approved case the borrower has not signed
- **WHEN** Marco Bautista prepares its booking, confirming all three items
- **THEN** the response is 409 problem details, the case is still `APPROVED`, and no booking or history entry is added

#### Scenario: R3 an approver or loan officer cannot use the booking API

- **GIVEN** Paolo Tan's signed case, and a second signed case already pending its booking check
- **WHEN** Rina Aquino (approver) calls prepare, approve, reject, retry booking and retry disbursement, and Paolo Tan (loan officer) calls prepare and approve
- **THEN** every response is 403 problem details with the detail "Your role does not allow this action.", and neither case changes

### Requirement: The maker can never check their own booking

The approve and reject actions SHALL refuse the user who prepared the case's
current booking with 403 problem details and the detail "You prepared this
booking, so another loan operations user must check it.", comparing stored
user IDs. The refusal SHALL change nothing and SHALL NOT call the core.

#### Scenario: R5 the maker's own approval is refused

- **GIVEN** Marco Bautista prepared the booking of Paolo Tan's signed case
- **WHEN** Marco approves it, then rejects it with a reason
- **THEN** both responses are 403 with the detail "You prepared this booking, so another loan operations user must check it.", the case is still `PENDING_BOOKING_CHECK`, no history entry is added, and no booking attempt is recorded

#### Scenario: R5 roles swapped, the rule still holds

- **GIVEN** Ella Reyes prepared the booking of a signed case
- **WHEN** Ella approves it, and then Marco Bautista approves it
- **THEN** Ella gets 403 and Marco's approval books the loan

### Requirement: The checker's approval books the loan and disburses it

A loan operations user other than the maker SHALL be able to approve a
`PENDING_BOOKING_CHECK` booking. The API SHALL book the loan in the core with
the signed offer's terms, store the account and schedule and move the case to
`BOOKED` (`LOAN_BOOKED`), then disburse the principal and move it to
`DISBURSED` (`LOAN_DISBURSED`), each step in one transaction. The response is
200 with the case.

#### Scenario: B2 maker prepares, checker approves: one account, one schedule, one disbursement

- **GIVEN** Marco Bautista prepared the booking of Paolo Tan's signed Maria Santos case, ₱150,000 for 24 months, grade A
- **WHEN** Ella Reyes approves it
- **THEN** the response is 200 with status `DISBURSED`; the case has one loan account with a core account number, principal 15000000, interest 4320000 and total 19320000 centavos, rate 120 basis points and tenor 24; its schedule has 24 rows of 805000 centavos; it has one disbursement of 15000000 centavos; the booking shows Marco as maker and Ella as checker; and the history ends with `LOAN_BOOKED` (`PENDING_BOOKING_CHECK` to `BOOKED`) and `LOAN_DISBURSED` (`BOOKED` to `DISBURSED`), both by Ella
- **AND** every loan account, schedule and disbursement value is marked simulated

#### Scenario: B3 the schedule total equals principal plus interest to the centavo

- **GIVEN** Paolo Tan's auto-approved Maria Santos case for ₱100,001 over 7 months (grade A, 120 basis points), signed, prepared by Marco Bautista
- **WHEN** Ella Reyes approves it
- **THEN** the loan account has principal 10000100, interest 840008 and total 10840108 centavos; rows 1 to 6 each have principal 1428585, interest 120001 and total 1548586; row 7 has principal 1428590, interest 120002 and total 1548592; and the rows' principal, interest and totals sum exactly to the account's

#### Scenario: B3 due dates fall monthly on the booking day, clamped to month end

- **GIVEN** a 6-month loan booked by the simulated core on 31 January 2027 (Philippine time)
- **WHEN** its schedule is produced
- **THEN** the due dates are 2027-02-28, 2027-03-31, 2027-04-30, 2027-05-31, 2027-06-30 and 2027-07-31

#### Scenario: B5 status, decision, offer, account, schedule and disbursement agree

- **GIVEN** Paolo Tan's Maria Santos case, ₱150,000 for 24 months, after Ella Reyes approved Marco Bautista's booking
- **WHEN** Marco reads the case
- **THEN** the status is `DISBURSED`; the decision is `AUTO_APPROVED` with grade A; the offer, the loan account and the disbursement all have principal 15000000; the offer's and the account's interest are both 4320000; the account's rate is the grade A rate; and the schedule sums to the account's totals

### Requirement: The checker can reject a prepared booking

A loan operations user other than the maker SHALL be able to reject a
`PENDING_BOOKING_CHECK` booking with a reason of 1 to 500 characters. The case
SHALL move back to `SIGNED` with one history entry `BOOKING_REJECTED`, the
booking SHALL show the checker and reason, and the case SHALL be preparable
again. No core call SHALL be made.

#### Scenario: B2 a rejected booking returns to Signed

- **GIVEN** Marco Bautista prepared the booking of a signed case
- **WHEN** Ella Reyes rejects it with the reason "Signature date unclear"
- **THEN** the response is 200 with status `SIGNED`, the booking shows Ella's rejection with that reason, the history ends with `BOOKING_REJECTED` from `PENDING_BOOKING_CHECK` to `SIGNED`, no loan account exists, and Marco can prepare it again

#### Scenario: B2 a rejection needs a reason

- **GIVEN** Marco Bautista prepared the booking of a signed case
- **WHEN** Ella Reyes rejects it with no reason, with only spaces, and with 501 characters
- **THEN** each response is 400 problem details with an `errors` entry for `reason`, and the case is still `PENDING_BOOKING_CHECK`

#### Scenario: B7 rejecting outside Pending booking check is a conflict

- **GIVEN** a signed case that nobody has prepared, and a disbursed case
- **WHEN** Ella Reyes rejects each with a reason
- **THEN** each response is 409 problem details and neither case changes

### Requirement: Booking and disbursement happen once per case

The core SHALL receive the key `book-<caseId>` and the disbursement service
`disburse-<caseId>` on every attempt for a case. A case SHALL have at most one
loan account and one disbursement, enforced by the database. An approve or
booking retry on a `BOOKED` case SHALL never book again: it SHALL go on to
disburse it once. On `DISBURSED` or `DISBURSEMENT_FAILED` it SHALL return 200
with the existing records and create none.

#### Scenario: B4 a repeated approval returns the same account

- **GIVEN** Ella Reyes approved Marco Bautista's booking and the case is `DISBURSED`
- **WHEN** Ella sends the same approval again, and then retries the booking
- **THEN** both responses are 200 with the same account number and disbursement reference, and the case still has one loan account, one schedule, one disbursement and no new history entry

#### Scenario: B4 a double-clicked approval books once

- **GIVEN** Marco Bautista prepared the booking of a signed case
- **WHEN** Ella Reyes sends two approvals at the same time
- **THEN** both responses are 200 with the same account number, the case has exactly one loan account and one disbursement, the core and disbursement simulators each hold one record for the case, and the history has exactly one `LOAN_BOOKED` and one `LOAN_DISBURSED`

#### Scenario: B4 a booked case without a disbursement is disbursed once, never booked again

- **GIVEN** a case left in `BOOKED` with its loan account and no disbursement (the request stopped between booking and disbursing), whose booking Marco Bautista prepared
- **WHEN** Marco approves it, then Ella Reyes approves it, then Ella retries the booking
- **THEN** Marco gets 403 and nothing changes; Ella's approval answers 200 with status `DISBURSED`, the same account number and one disbursement; her retry answers 200 with the same records; and the core simulator was asked to book only once for the case

#### Scenario: B4 the database refuses a second account or disbursement

- **GIVEN** a disbursed case
- **WHEN** a database session inserts a second loan account, and then a second disbursement, for the same case
- **THEN** both inserts fail on a uniqueness rule and the case still has one of each

#### Scenario: B7 approving outside Pending booking check is a conflict

- **GIVEN** a signed case that nobody has prepared, and a case in `BOOKING_FAILED`
- **WHEN** Ella Reyes approves each
- **THEN** each response is 409 problem details and neither case changes

### Requirement: A core failure sends the case to the exception queue

If the core fails (outage, timeout or a reply that does not reconcile), the
case SHALL move to `BOOKING_FAILED` with one history entry `BOOKING_FAILED`,
no loan account SHALL be stored, and the response SHALL be 200 with the case.
The failure SHALL never decline or close the case.

#### Scenario: X2 a core timeout moves the case to Booking failed

- **GIVEN** the core simulator is set to `timeout`, with the timeout configured to 200 milliseconds for the test, and Marco Bautista prepared the booking of a signed case
- **WHEN** Ella Reyes approves it
- **THEN** the response is 200 with status `BOOKING_FAILED`, the case has no loan account and no disbursement, its latest attempt is a failed booking with reason `timeout` and key `book-<caseId>`, the history ends with `BOOKING_FAILED` by Ella, and the case appears in the bookings queue's exceptions

#### Scenario: X2 an unusable core reply is a failure, not a booking

- **GIVEN** the core simulator is set to `malformed` and a prepared booking
- **WHEN** a checker approves it
- **THEN** the case is `BOOKING_FAILED` with a failed attempt of reason `malformed`, and no loan account or schedule is stored

### Requirement: A failed booking is retried with the same key

Any loan operations user, including the maker, SHALL be able to retry a
`BOOKING_FAILED` case. The retry SHALL send the same key, so an account the
core created before its reply was lost is returned, not duplicated. On
success the case moves to `BOOKED` (`LOAN_BOOKED`) and is then disbursed; on
another failure it stays `BOOKING_FAILED` and the failed attempt is recorded.

#### Scenario: X2 a retry after a core timeout creates exactly one account

- **GIVEN** a case that went to `BOOKING_FAILED` because the core timed out after creating the account (A-34)
- **WHEN** the core simulator is set back to `none` and Marco Bautista (the maker) retries the booking
- **THEN** the response is 200 with status `DISBURSED`; the loan account number is the one the core created during the timed-out attempt; the core simulator holds exactly one account for the case and the case has exactly one loan account; and the attempts show the failed and then the succeeded booking, both with key `book-<caseId>`

#### Scenario: X2 a retry while the core is still down keeps the case in the exception queue

- **GIVEN** a case in `BOOKING_FAILED` and the core simulator set to `outage`
- **WHEN** Ella Reyes retries the booking
- **THEN** the response is 200 with status `BOOKING_FAILED`, a second failed attempt with reason `outage` is recorded, no history entry is added and no loan account exists

#### Scenario: B7 retrying a booking that has not failed is a conflict

- **GIVEN** a signed case and a case pending its booking check
- **WHEN** Ella Reyes retries the booking on each
- **THEN** each response is 409 problem details and neither case changes

### Requirement: A failed disbursement is retried with the same key

If disbursement fails, the case SHALL move from `BOOKED` to
`DISBURSEMENT_FAILED` (`DISBURSEMENT_FAILED`) and keep its loan account. Any
loan operations user SHALL be able to retry a `DISBURSEMENT_FAILED` case, or a
`BOOKED` case with no disbursement, with the same key; on success it moves to
`DISBURSED` (`LOAN_DISBURSED`). A `DISBURSED` case gets 200 with its
disbursement; other statuses get 409.

#### Scenario: X2 a disbursement timeout and retry disburse exactly once

- **GIVEN** the disbursement simulator is set to `timeout` (200 milliseconds for the test) and a prepared booking
- **WHEN** a checker approves it, the simulator is set back to `none`, and Marco Bautista retries the disbursement
- **THEN** the approval answers 200 with status `DISBURSEMENT_FAILED`, one loan account and no disbursement; a second approval sent in that status answers 200 with the case unchanged and no new attempt; the retry answers 200 with status `DISBURSED`; the disbursement reference is the one the simulator created during the timed-out attempt; and the case has exactly one disbursement

#### Scenario: B7 retrying disbursement before booking is a conflict

- **GIVEN** a case pending its booking check
- **WHEN** Ella Reyes retries its disbursement
- **THEN** the response is 409 problem details and the case does not change

### Requirement: Every core and disbursement call is recorded

Each call to the core or the disbursement service for a booking SHALL be
stored as an append-only attempt: case, kind (booking or disbursement), key,
outcome (succeeded or failed), failure reason (`outage`, `timeout` or
`malformed`), acting user and role, request ID and time, in the same
transaction as the outcome. The case view SHALL list the attempts, oldest
first.

#### Scenario: B6 attempts trace a failure and its retry

- **GIVEN** a case whose booking timed out once and then succeeded on retry
- **WHEN** Marco Bautista reads it
- **THEN** its attempts are, in order: booking failed (`timeout`) by the checker, booking succeeded by Marco, disbursement succeeded by Marco, each with its key and the request ID of the request that made it

### Requirement: Booking records are append-only

Booking preparations, booking checks, loan accounts, schedule rows,
disbursements and booking attempts SHALL never be changed or removed. The
database SHALL refuse any update, delete or truncation of them.

#### Scenario: B6 booking records cannot be changed or removed

- **GIVEN** a disbursed case whose booking timed out once before succeeding
- **WHEN** a database session tries to update, delete and truncate (with `CASCADE`), in turn, its booking preparation, booking check, loan account, a schedule row, its disbursement and an attempt
- **THEN** every update and delete fails with an error saying that table is append-only, every truncate fails with an error saying a table is append-only, and every record is unchanged

### Requirement: Booking actions take JSON only

Prepare, approve, reject and both retries SHALL accept only a JSON body
(415 otherwise) and SHALL refuse undeclared fields with 400. Approve and both
retries take an empty object.

#### Scenario: P4 booking actions refuse non-JSON and extra fields

- **GIVEN** Marco Bautista prepared the booking of a signed case
- **WHEN** Ella Reyes approves it with a form-encoded body, and again with a JSON body containing `accountNumber`
- **THEN** the responses are 415 and 400, the case is still `PENDING_BOOKING_CHECK`, and no attempt is recorded

### Requirement: Console booking actions show the checklist and are confirmed

The console case page SHALL show loan operations the checklist with a box per
item and "Prepare booking" on a `SIGNED` case; to a user other than the
maker, a choice of Approve or Reject (none chosen at first; Reject reveals
the reason) with one button, "Approve booking" or "Reject booking"; "Retry
booking" or "Retry disbursement" on a failed case. Each button SHALL open a
confirm dialog first.

#### Scenario: U1 approving a booking asks for confirmation first

- **GIVEN** Marco Bautista prepared the booking of a signed case and Ella Reyes opens it in the console
- **WHEN** she chooses Approve, presses "Approve booking", cancels the dialog, then presses it again and confirms
- **THEN** cancelling sends no request, and confirming books and disburses the loan and the page shows status Disbursed, the loan account, its schedule and the disbursement

#### Scenario: U1 rejecting a booking needs a reason

- **GIVEN** Ella Reyes is checking a booking Marco Bautista prepared
- **WHEN** she chooses Reject
- **THEN** the reason field appears, "Reject booking" stays disabled until a reason is written, and confirming sends one rejection with that reason

#### Scenario: U1 the maker sees no approve button on their own booking

- **GIVEN** Marco Bautista prepared the booking of a signed case
- **WHEN** he opens the case in the console
- **THEN** the page says the booking is waiting for another loan operations user and shows no "Approve booking" or "Reject booking" button and no booking-check choice

#### Scenario: U1 preparing needs every box ticked

- **GIVEN** Marco Bautista opens a signed case in the console
- **WHEN** he has ticked two of the three checklist boxes
- **THEN** "Prepare booking" is disabled, and once the third box is ticked it opens a confirm dialog before sending

#### Scenario: U3 the loan account and disbursement are labelled simulated

- **GIVEN** a disbursed case
- **WHEN** any loan operations user opens it in the console
- **THEN** the loan account, schedule and disbursement sections say they come from the simulated core and disbursement services, and amounts are shown in pesos

### Requirement: An approved referral books at its approved terms

Booking an approved referral SHALL use the signed offer's terms, never the
requested amount and tenor.

#### Scenario: B3 Joel's counter-offer schedule reconciles to the centavo

- **GIVEN** Joel Reyes's signed counter-offer of ₱120,000 for 36 months at grade C, prepared by Marco Bautista
- **WHEN** Ella Reyes approves the booking
- **THEN** the loan account has principal 12000000, interest 6912000 and total 18912000 centavos at 160 basis points over 36 months; rows 1 to 35 each total 525333 centavos and row 36 totals 525345; the rows sum exactly to the account's totals; and one disbursement of 12000000 centavos is recorded
