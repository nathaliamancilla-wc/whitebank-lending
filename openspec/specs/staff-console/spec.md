# staff-console Specification

## Purpose

What the staff console's shell and shared presentation guarantee to bank
staff: role-scoped navigation, readable statuses, a case page that shows where
a case is and what the viewer can do next, and controls usable by keyboard.
Every rule stays enforced in the API; the console only presents it.

## Requirements

### Requirement: Navigation shows only the signed-in role's work

Every signed-in console page SHALL show a navigation menu with only the items
the signed-in role uses, grouped by purpose. It SHALL show the user's display
name and role and a sign-out control. Staff roles SHALL NOT see Simulator
controls or the Audit log; only the testing account's menu has them (A-65). Hiding an item is a convenience only; the API still refuses the
route to other roles, and the console then sends the user to their own queue.

#### Scenario: R1 a loan officer sees the officer's work

- **GIVEN** Paolo Tan (loan officer) is signed in
- **WHEN** any console page loads
- **THEN** the menu shows "Referrals" under My work, "My applications" and "New application" under Applications, and no "Simulator controls", with his name and the role "Loan officer"

#### Scenario: R1 an approver sees only the approvals queue

- **GIVEN** Rina Aquino (approver) is signed in
- **WHEN** any console page loads
- **THEN** the menu shows "Approvals" under My work, and shows none of "Simulator controls", "Referrals", "My applications", "New application" or "Bookings"

#### Scenario: R1 loan operations sees only the bookings queue

- **GIVEN** Marco Bautista (loan operations) is signed in
- **WHEN** any console page loads
- **THEN** the menu shows "Bookings" under Closing & booking, and shows neither "Simulator controls" nor any of the officer's or approver's items

#### Scenario: R4 a hidden page is still refused by the API

- **GIVEN** Rina Aquino is signed in and the menu shows no "My applications"
- **WHEN** she opens the My applications address directly
- **THEN** the API answers 403, she sees no applications, and the console sends her to her own approvals queue

#### Scenario: R4 the New application page is refused for other roles

- **GIVEN** Marco Bautista (loan operations) is signed in and the menu shows no "New application"
- **WHEN** he opens the New application address directly
- **THEN** the API refuses the applicant list with 403, he sees no form, and the console sends him to his own bookings queue

#### Scenario: R4 another role's queue sends the user to their own

- **GIVEN** Rina Aquino (approver) is signed in
- **WHEN** she opens the referrals queue address directly
- **THEN** the API answers 403 and the console sends her to the approvals queue; if her own queue were refused, the page would say so instead of redirecting again

#### Scenario: R1 the testing account sees only testing tools

- **GIVEN** Test Admin is signed in
- **WHEN** any console page loads
- **THEN** the menu shows "Simulator controls", "Audit log" and "All cases" under Testing, with the name "Test Admin" and the role "Test admin", and shows no queue, "My applications" or "New application"

#### Scenario: R4 a staff user opening Simulator controls is sent to their queue

- **GIVEN** Marco Bautista (loan operations) is signed in and the menu shows no "Simulator controls"
- **WHEN** he opens the Simulator controls address directly
- **THEN** the API answers 403, he sees no simulator modes, and the console sends him to his bookings queue

#### Scenario: R4 a staff user opening the audit log is sent to their queue

- **GIVEN** Rina Aquino (approver) is signed in and the menu shows no "Audit log"
- **WHEN** she opens the audit log address directly
- **THEN** the API answers 403, she sees no entries, and the console sends her to her approvals queue

### Requirement: The role's queue item shows its count

The menu item for the signed-in role's own queue SHALL show how many cases
the queue holds, as returned by that queue. If the count cannot be read, the
item SHALL still show and link to the queue, without a count and without an
error on the page.

#### Scenario: R1 the officer's referrals item shows one case

- **GIVEN** Paolo Tan has exactly one referred case
- **WHEN** any console page loads
- **THEN** the "Referrals" menu item shows the count 1

#### Scenario: U2 the menu works when the count cannot be read

- **GIVEN** the queue request fails while the current user is known
- **WHEN** a console page loads
- **THEN** the role's queue item is shown and links to the queue, no count is shown, and the page shows no error for it

### Requirement: The current location is always visible

Every signed-in page SHALL mark its menu item as current and show
breadcrumbs that lead back to the role's queue (for the testing account,
which has no queue, to All cases). A case page's breadcrumbs
SHALL end with the case reference.

#### Scenario: R1 a case page shows where the user is

- **GIVEN** Paolo Tan opens his case PL-000001 from the referrals queue
- **WHEN** the page loads
- **THEN** the breadcrumbs read "My work / Referrals / PL-000001", the "Referrals" part links to the referrals queue, and no menu item other than the one for the current page is marked current

#### Scenario: R1 the testing account's case page leads back to All cases

- **GIVEN** Test Admin opens a case page
- **WHEN** the page loads
- **THEN** the breadcrumbs read "Testing", "All cases" (a link to the list) and the case reference, and "All cases" is marked current in the menu

### Requirement: The role's home explains itself on first use

Each role's queue page SHALL show a "Getting started" card that says in plain
language what the role does there and what to do first. The card SHALL be
dismissible and stay dismissed in that browser. The page SHALL work the same
when the browser keeps no storage.

#### Scenario: R1 an approver dismisses getting started

- **GIVEN** Rina Aquino opens the approvals queue for the first time in this browser
- **WHEN** she dismisses the "Getting started" card and reloads the page
- **THEN** the card is not shown again, and the queue is unchanged

#### Scenario: U2 getting started without browser storage

- **GIVEN** the browser refuses local storage
- **WHEN** Paolo Tan opens the referrals queue
- **THEN** the "Getting started" card shows, can be dismissed for the visit, and no error is shown

### Requirement: Statuses and outcomes are shown with a label and a tone

Every case status, decision outcome and grade the console shows SHALL carry
its plain-language label plus a consistent tone. The tones are positive
(approved, signed, booked, disbursed, auto-approve), pending (referred,
pending approval, pending booking check, refer), negative (declined,
auto-declined, offer declined, booking or disbursement failed, auto-decline)
and informational (submitted). Colour is never the only signal.

#### Scenario: D7 a referred case shows its outcome, grade and reasons

- **GIVEN** Paolo Tan opens Joel Reyes's referred case
- **WHEN** the page loads
- **THEN** the status reads "Referred" with the pending tone, the outcome reads "Referred for review" with the pending tone, the score reads "612 (grade C)" with a grade C badge, and each reason code's label is listed

#### Scenario: D7 an auto-declined case shows its reasons with the negative tone

- **GIVEN** Paolo Tan's case for Ramon Cruz was auto-declined on a sanctions match
- **WHEN** he opens it
- **THEN** the status and outcome carry the negative tone, the score shows as not scored, and the sanctions reason label is listed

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

### Requirement: Run decision asks for confirmation

Running the decision on a case still in Submitted SHALL first show a confirm
dialog that says what will happen. Cancelling SHALL send nothing.

#### Scenario: U1 run decision asks first

- **GIVEN** Paolo Tan's case is still `SUBMITTED` with no decision
- **WHEN** he clicks "Run decision"
- **THEN** a dialog asks him to confirm, and no request is sent until he confirms

#### Scenario: U1 cancelling run decision changes nothing

- **GIVEN** the run decision dialog is open
- **WHEN** Paolo Tan cancels it
- **THEN** the dialog closes, no request is sent, and the case is still Submitted

### Requirement: Choice lists are usable by keyboard

Every choice list in the console (applicant, override reason, simulator mode)
SHALL open, move between options, choose and close with the keyboard. Each
SHALL announce its label and current value to assistive technology. Closing
it without choosing SHALL leave the value unchanged.

#### Scenario: A1 the officer picks an applicant by keyboard

- **GIVEN** Paolo Tan is on the new application form
- **WHEN** he focuses "Applicant", opens it with the keyboard, moves to Maria Santos, presses Enter, and submits valid terms
- **THEN** the application saves as Submitted for Maria Santos

#### Scenario: X1 escape leaves a simulator mode unchanged

- **GIVEN** the bureau simulator's mode is `none`
- **WHEN** a user opens the "Credit bureau mode" list, moves to `outage`, and presses Escape
- **THEN** the list closes, the mode still reads `none`, and no change is sent to the API

### Requirement: Loading and failures are shown plainly

While a queue or case page loads, the console SHALL show a loading state in
the page layout. If any console page (a queue, a case, My applications, New
application, Simulator controls) cannot load for a reason other than "not
found" or a refused role, it SHALL show a plain message and the request ID
when one is known, never a stack trace or internal message, with a way back
to the role's queue.

#### Scenario: U2 an unexpected error shows a plain message

- **GIVEN** the API answers a case read with 500 problem details carrying a request ID
- **WHEN** Paolo Tan opens that case
- **THEN** the page says it could not be loaded, shows the request ID and a link back to his queue, and shows no stack trace or internal error text

#### Scenario: U2 a queue that cannot load shows a plain message

- **GIVEN** the API answers the approvals queue with 500 problem details carrying a request ID
- **WHEN** Rina Aquino opens the approvals queue
- **THEN** the page says the queue could not be loaded and shows the request ID, with no stack trace or internal error text

#### Scenario: U2 My applications that cannot load shows a plain message

- **GIVEN** the API answers Paolo Tan's case list with 500 problem details carrying a request ID
- **WHEN** he opens My applications
- **THEN** the page says his applications could not be loaded and shows the request ID, with no internal error text

#### Scenario: U2 New application that cannot load shows a plain message

- **GIVEN** the API answers the applicant list with 500 problem details carrying a request ID
- **WHEN** Paolo Tan opens New application
- **THEN** the page says the applicants could not be loaded and shows the request ID, with no form and no internal error text

#### Scenario: U2 Simulator controls that cannot load show a plain message

- **GIVEN** the API answers the simulator list with 500 problem details carrying a request ID
- **WHEN** a signed-in user opens Simulator controls
- **THEN** the page says the simulators could not be loaded and shows the request ID, with no internal error text

### Requirement: Unknown pages show a not-found page

An address the console does not have, including an unknown queue name, SHALL
show a "Page not found" page in the console's style that says the page does
not exist and links back to the user's work, instead of the framework's
default 404. It SHALL show no stack trace or internal message.

#### Scenario: U2 an unknown address shows the not-found page

- **GIVEN** Paolo Tan is signed in
- **WHEN** he opens `/foo`
- **THEN** the page is titled "Page not found", says the page does not exist, and has a "Back to my work" link to `/`, which sends him to his own queue

#### Scenario: U2 an unknown queue name shows the not-found page

- **GIVEN** Rina Aquino is signed in
- **WHEN** she opens `/queues/foo`
- **THEN** the "Page not found" page is shown with its "Back to my work" link, and the API is never asked for a queue named `foo`

### Requirement: Action confirmations match the outcome

After a consequential case action the API accepts, the console SHALL show a
success confirmation only when the returned case reached that action's
outcome (`DISBURSED` for booking approval, booking retry and disbursement
retry). In any other case (`BOOKING_FAILED`, `DISBURSEMENT_FAILED`, `BOOKED`
or an unreadable reply) it SHALL show an error that names the next step,
and SHALL NOT say the loan was booked or disbursed.

#### Scenario: X2 a booking approval that fails at the core is not shown as success

- **GIVEN** Ella Reyes checks Marco Bautista's booking and the core times out, so the API answers 200 with the case `BOOKING_FAILED`
- **WHEN** she confirms "Approve booking"
- **THEN** the console shows an error saying the core did not book the loan and to retry the booking, and no message saying it was booked or disbursed

#### Scenario: X2 a booking approval that disburses says so

- **GIVEN** Ella Reyes checks Marco Bautista's booking and the API answers 200 with the case `DISBURSED`
- **WHEN** she confirms "Approve booking"
- **THEN** the console confirms the loan is booked and disbursed

#### Scenario: X2 a booking approval whose disbursement has not finished is not shown as success

- **GIVEN** Ella Reyes checks Marco Bautista's booking and the API answers 200 with the case `BOOKED`
- **WHEN** she confirms "Approve booking"
- **THEN** the console shows an error saying the disbursement has not finished, and no message saying it was disbursed

#### Scenario: X2 an unreadable booking reply is not shown as success

- **GIVEN** Ella Reyes checks Marco Bautista's booking and the API answers 200 with no readable case
- **WHEN** she confirms "Approve booking"
- **THEN** the console shows an error asking her to check the case's status, and no success message

#### Scenario: X2 a disbursement retry that fails again is not shown as success

- **GIVEN** a case is `DISBURSEMENT_FAILED` and the retry answers 200 with the case still `DISBURSEMENT_FAILED`
- **WHEN** Ella Reyes confirms "Retry disbursement"
- **THEN** the console shows an error saying the disbursement failed again and to retry it

### Requirement: The decision card names the versions that decided

The case page's decision card SHALL label the decision with the rule set and
scorecard versions stored on the decision record, never a fixed version.

#### Scenario: D8 the decision card names the stored versions

- **GIVEN** a case whose decision record has rule set `ruleset-v2` and scorecard `scorecard-v2`
- **WHEN** its case page is shown
- **THEN** the decision card is labelled with `ruleset-v2` and `scorecard-v2`, and nowhere says "v1"

### Requirement: The testing account reads cases without acting

The testing account's "All cases" page SHALL list every case newest first,
and each case page SHALL show every section read-only: no action control, and
a "Next action" panel saying the testing account takes no case actions. The
API stays the control (ADR-002 R8).

#### Scenario: R4 the testing account's case page has no actions

- **GIVEN** a Submitted case with no decision yet, a case awaiting Paolo Tan's recommendation, and a case awaiting a booking check
- **WHEN** Test Admin opens each case page
- **THEN** every section is shown, there is no "Run decision", recommendation, approval, borrower or booking control, and the Next action panel says testing accounts take no case actions

#### Scenario: R4 the All cases page lists every case

- **GIVEN** the API returns three cases for Test Admin
- **WHEN** Test Admin opens All cases
- **THEN** the page lists the three cases newest first with reference, applicant, status, amount and tenor, each linking to its case page

### Requirement: History names the simulated services

The case history's plain-language labels SHALL name the core and the
disbursement as simulated for the booking and disbursement entries, so the
audit trail never reads as a live integration.

#### Scenario: U3 booking history entries say simulated

- **GIVEN** a case that was booked and disbursed, and a case whose booking failed at the core
- **WHEN** a viewer opens each history
- **THEN** the entries read "Loan booked in the simulated core", "Loan disbursed (simulated)" and "Booking failed at the simulated core", each still with its recorded action code

### Requirement: Deciding again asks for confirmation

On a referral the API says can be decided again, the creating officer's
referral card SHALL explain that a provider was unavailable and offer "Decide
again", which SHALL first show a confirm dialog saying what will happen.
Cancelling SHALL send nothing. Other viewers SHALL see no such button.

#### Scenario: U1 deciding again asks first

- **GIVEN** Paolo Tan's outage referral that the API says can be decided again
- **WHEN** he clicks "Decide again"
- **THEN** a dialog asks him to confirm, and no request is sent until he confirms; confirming sends the request once

#### Scenario: U1 cancelling decide again changes nothing

- **GIVEN** the decide-again dialog is open
- **WHEN** Paolo Tan cancels it
- **THEN** the dialog closes and no request is sent

#### Scenario: X3 the next action points to deciding again

- **GIVEN** Paolo Tan's outage referral that the API says can be decided again
- **WHEN** he opens its case page
- **THEN** the next-action panel tells him a provider was unavailable and that he can decide the case again once it is back, or recommend decline

#### Scenario: R4 only the creating officer sees Decide again

- **GIVEN** an outage referral that can be decided again
- **WHEN** an approver views it, and separately Paolo Tan views a referral that cannot be decided again
- **THEN** neither page shows a "Decide again" button

### Requirement: The decision card shows the replay check and earlier decisions

The decision card SHALL show the replay check the API reports for the latest
decision (identical, or a warning when it is not), and SHALL list earlier
decisions, oldest first, with outcome, reasons and time. When the API sends no
replay check or no earlier decisions (an API older than the console), the card
SHALL show the rest of the decision without them and SHALL NOT fail.

#### Scenario: D8 the decision card shows an identical replay

- **GIVEN** a case whose decision reports an identical replay
- **WHEN** its case page is shown
- **THEN** the decision card says the stored inputs replay to the identical result with the stored versions

#### Scenario: D8 the decision card warns when a replay differs

- **GIVEN** a case whose decision reports a replay that is not identical
- **WHEN** its case page is shown
- **THEN** the decision card shows a warning that the replay does not match

#### Scenario: D8 the decision card lists an earlier decision

- **GIVEN** a case decided again after an outage, with one earlier decision `REFERRED` for "Credit bureau unavailable"
- **WHEN** its case page is shown
- **THEN** the decision card lists that earlier decision with its outcome, reason label and time

#### Scenario: U2 a case from an older API still shows its decision

- **GIVEN** a referred case whose API answer has no replay check on its decision, no earlier decisions and no "can decide again" flag on its referral part
- **WHEN** an approver opens its case page
- **THEN** the page shows the case with its decision outcome, score and reasons, no replay row, no earlier decisions and no "Decide again" button, and no error page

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

### Requirement: The top bar shows the work waiting for the user

Beside the signed-in staff user's name, the console SHALL show a notification
bell with the number of cases waiting for that user, taken from their role's
queue. A booking the user prepared SHALL NOT be counted as waiting for their
check. Opening the bell SHALL list up to five of those cases, each as a plain
sentence naming the applicant, the amount and the next step, with an icon,
linking to the section where the user acts, and link to the full queue. The
testing account has no bell.

#### Scenario: R1 an operator's bell lists bookings to prepare and to check

- **GIVEN** one signed case ready to prepare, and one booking prepared by Ella Reyes awaiting a check
- **WHEN** Marco Bautista opens any console page and opens the bell
- **THEN** the bell shows 2, and lists one entry saying the loan is signed and its booking should be prepared, and one saying the booking was prepared by Ella Reyes and is waiting for his check, each naming the applicant and amount and linking to the case's Booking section

#### Scenario: R5 the maker is not asked to check their own booking

- **GIVEN** a booking Marco Bautista prepared, awaiting a check, and nothing else in the bookings queue
- **WHEN** Marco opens the bell, and Ella Reyes opens hers
- **THEN** Marco's bell shows no waiting case, and Ella's shows 1, saying the booking was prepared by Marco Bautista and is waiting for her check

#### Scenario: R1 officers and approvers see their own waiting work

- **GIVEN** a referred case of Paolo Tan's and a case awaiting approval above Jose Santos's authority
- **WHEN** Paolo opens his bell, and Jose opens his
- **THEN** Paolo's says the application was referred to him and to recommend a decision, linking to its Referral review section, and Jose's says the loan is above his approval authority, that another approver can approve it, or he can decline it

#### Scenario: R1 the bell links to the full queue and closes with Escape

- **GIVEN** an approver with seven cases awaiting approval
- **WHEN** she opens the bell
- **THEN** the bell shows 7, lists five cases and a "View all" link to the approvals queue, and Escape closes the list

#### Scenario: U2 the bell is quiet when the queue cannot be read

- **GIVEN** the user's queue cannot be read
- **WHEN** any console page loads
- **THEN** the page loads, and the bell shows no number and says the waiting work could not be loaded

#### Scenario: R1 the testing account has no bell

- **GIVEN** Test Admin is signed in
- **WHEN** any console page loads
- **THEN** the top bar shows no notification bell
