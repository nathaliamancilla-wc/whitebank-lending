## MODIFIED Requirements

### Requirement: The case page shows where the case is in the pipeline

A case page SHALL show a header with the reference, applicant, amount, tenor,
product, status and (when scored) grade, and a pipeline of the stages
Submitted, Decision, Review, Approval, Offer & signature, Booking and
Disbursed, drawn as numbered steps joined by a line. It marks stages done
(with a check), current and skipped, and where a case stopped or failed. Each
stage's state is also given as text.

#### Scenario: A3 an auto-approved case skips review and approval

- **GIVEN** Maria Santos's ₱150,000 / 24-month case was auto-approved
- **WHEN** Paolo Tan opens it, and reloads it
- **THEN** both times the header shows PL reference, "Maria Santos", "₱150,000.00", "24 months", status "Approved" and grade A, Submitted and Decision are done, Review and Approval are skipped, and Offer & signature is current

#### Scenario: A3 the stepper numbers the stages and checks the done ones

- **GIVEN** Maria Santos's auto-approved case
- **WHEN** a viewer opens it
- **THEN** the pipeline lists the seven stages in order, Submitted and Decision show a check, Offer & signature shows its step number 5 as the current step, and each stage's state is readable as text

#### Scenario: B5 a failed booking shows where it stopped

- **GIVEN** a case whose booking failed on a core timeout
- **WHEN** Marco Bautista opens it
- **THEN** the status reads "Booking failed" with the negative tone and the pipeline marks Booking as failed, not done

#### Scenario: B5 a declined case shows where it ended

- **GIVEN** a case an approver declined
- **WHEN** a viewer opens it
- **THEN** the pipeline marks Approval as the stage where the case ended and shows no later stage as current

### Requirement: The case page shows the viewer's next action in one place

A case page SHALL show a "Next action" panel that names, in plain language,
the signed-in user's step on the case and links to the section holding its
controls. With no step, it SHALL say "No action for your role at this stage."
(the testing account: "Testing accounts take no case actions.", A-66). All
sections stay on the page, with no separate section menu.

#### Scenario: V4 an approver above authority sees no Approve on the case page

- **GIVEN** Maria Santos's ₱400,000 case awaits approval
- **WHEN** Jose Santos opens it
- **THEN** the "Next action" panel says the amount is above his approval authority, the page offers no way to approve (no Approve choice and no "Approve loan" button), and Decline is still offered

#### Scenario: R5 the booking's maker sees no approval on the case page

- **GIVEN** Marco Bautista prepared a booking that awaits its check
- **WHEN** Marco Bautista opens the case
- **THEN** the "Next action" panel says another loan operations user must check it, and the page shows no "Approve booking" or "Reject booking" button and no booking-check choice

#### Scenario: V1 the officer's next action on a referred case is the recommendation

- **GIVEN** Paolo Tan opens his referred Joel Reyes case
- **WHEN** the page loads
- **THEN** the "Next action" panel says to recommend a decision and links to the "Referral review" section, which holds the form to recommend approve as requested, counter-offer or decline and still lists the triggers and the automated recommendation

#### Scenario: R4 a viewer without an action sees none

- **GIVEN** Rina Aquino approved a referred case, which is now `APPROVED` and awaiting the borrower, and she opens it
- **WHEN** the page loads
- **THEN** the "Next action" panel reads "No action for your role at this stage." and the page shows no Approve, Decline, Accept or booking button

#### Scenario: U4 the case page has no section menu

- **GIVEN** any case
- **WHEN** a viewer opens it
- **THEN** the page has no "Loan file sections" menu, every section is still rendered, and the header shows the reference, applicant and status

#### Scenario: B6 the history reads in plain language

- **GIVEN** a case that went from Submitted to Referred
- **WHEN** a viewer opens its history
- **THEN** each entry leads with a plain-language action, then the actor's name and role, the time, and the from and to statuses, in the order they happened (as the A3 page test already requires), and still shows the recorded action code as secondary text

## ADDED Requirements

### Requirement: Labels inside figure tiles wrap

A status or outcome label shown inside a figure tile SHALL wrap onto another
line, keeping its tone, rather than run past the tile's edge. Figure values in
a row of tiles SHALL line up with one another.

#### Scenario: D7 a long outcome label stays inside its tile

- **GIVEN** Joel Reyes's referred case, whose outcome reads "Referred for review"
- **WHEN** a viewer opens it at a width where the decision's Outcome tile is narrower than that label
- **THEN** the label wraps inside the tile with its pending tone, and nothing runs past the tile's edge

#### Scenario: U4 offer figures line up

- **GIVEN** Maria Santos's approved case with its offer
- **WHEN** a viewer opens it
- **THEN** Amount, Tenor, Interest and Total repayable each show their value on one line, in tiles whose values line up even when a label wraps

### Requirement: Final actions say they are final

Every console confirm dialog for an action that cannot be undone SHALL say so
in plain words: approving or declining a loan, sending a recommendation,
accepting or declining the offer, preparing a booking and approving a booking.
Approving or declining a loan SHALL say "This decision is final and cannot be
edited." Rejecting a booking SHALL say the booking can be prepared again, and a
retry SHALL say it is safe to repeat. Cancelling any of them SHALL send nothing.

#### Scenario: U1 the approve dialog says the decision is final

- **GIVEN** Rina Aquino is on a case awaiting approval
- **WHEN** she chooses Approve and presses "Approve loan"
- **THEN** the dialog names the terms and says "This decision is final and cannot be edited.", and no request is sent until she confirms

#### Scenario: U1 the decline dialog says the decision is final

- **GIVEN** Rina Aquino has chosen Decline with a reason code and a reason
- **WHEN** she presses "Decline loan"
- **THEN** the dialog names the reason and says "This decision is final and cannot be edited."

#### Scenario: U1 accepting the offer says it cannot be undone

- **GIVEN** Paolo Tan is on his approved case
- **WHEN** he presses "Accept offer and e-sign"
- **THEN** the dialog says the acceptance cannot be undone

#### Scenario: U1 rejecting a booking says it can be prepared again

- **GIVEN** Ella Reyes is checking a booking Marco Bautista prepared
- **WHEN** she chooses Reject with a reason and presses "Reject booking"
- **THEN** the dialog says the case goes back to Signed and the booking can be prepared again
