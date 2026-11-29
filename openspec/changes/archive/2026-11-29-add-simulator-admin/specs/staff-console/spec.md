# Spec Delta: staff-console

## MODIFIED Requirements

### Requirement: Navigation shows only the signed-in role's work

Every signed-in console page SHALL show a navigation menu with only the items
the signed-in role uses, grouped by purpose. It SHALL show the user's display
name and role and a sign-out control. Staff roles SHALL NOT see Simulator
controls; only the testing account's menu has them (A-65). Hiding an item is a convenience only; the API still refuses the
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
- **THEN** the menu shows "Simulator controls" and "All cases" under Testing, with the name "Test Admin" and the role "Test admin", and shows no queue, "My applications" or "New application"

#### Scenario: R4 a staff user opening Simulator controls is sent to their queue

- **GIVEN** Marco Bautista (loan operations) is signed in and the menu shows no "Simulator controls"
- **WHEN** he opens the Simulator controls address directly
- **THEN** the API answers 403, he sees no simulator modes, and the console sends him to his bookings queue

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

### Requirement: The case page shows the viewer's next action in one place

A case page SHALL show a "Next action" panel that names, in plain language,
the step the signed-in user can take on the case in its current status and
links to the section holding its controls (the same actions and checks as
before). With no step, it SHALL say "No action for your role at this stage." (the
testing account: "Testing accounts take no case actions.", A-66).
All sections stay on the page, with a section menu.

#### Scenario: V4 an approver above authority sees no Approve on the case page

- **GIVEN** Maria Santos's ₱400,000 case awaits approval
- **WHEN** Jose Santos opens it
- **THEN** the "Next action" panel says the amount is above his approval authority, the page shows no Approve button, and Decline is still offered

#### Scenario: R5 the booking's maker sees no approval on the case page

- **GIVEN** Marco Bautista prepared a booking that awaits its check
- **WHEN** Marco Bautista opens the case
- **THEN** the "Next action" panel says another loan operations user must check it, and the page shows no "Approve booking" or "Reject booking" button

#### Scenario: V1 the officer's next action on a referred case is the recommendation

- **GIVEN** Paolo Tan opens his referred Joel Reyes case
- **WHEN** the page loads
- **THEN** the "Next action" panel says to recommend a decision and links to the "Referral review" section, which holds the form to recommend approve as requested, counter-offer or decline and still lists the triggers and the automated recommendation

#### Scenario: R4 a viewer without an action sees none

- **GIVEN** Rina Aquino approved a referred case, which is now `APPROVED` and awaiting the borrower, and she opens it
- **WHEN** the page loads
- **THEN** the "Next action" panel reads "No action for your role at this stage." and the page shows no Approve, Decline, Accept or booking button

#### Scenario: B6 the history reads in plain language

- **GIVEN** a case that went from Submitted to Referred
- **WHEN** a viewer opens its history
- **THEN** each entry shows a plain-language action, the actor's name and role, the time, and the from and to statuses, in the order they happened (as the A3 page test already requires), and still shows the recorded action code

## ADDED Requirements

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
