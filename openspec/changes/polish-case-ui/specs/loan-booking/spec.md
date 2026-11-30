## MODIFIED Requirements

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
