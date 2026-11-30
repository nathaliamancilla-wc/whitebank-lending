## ADDED Requirements

### Requirement: The top bar shows the work waiting for the user

Beside the signed-in staff user's name, the console SHALL show a notification
bell with the number of cases waiting for that user, taken from their role's
queue. A booking the user prepared SHALL NOT be counted as waiting for their
check. Opening the bell SHALL list up to five of those cases, each linking to
the section of the case where the user acts, and link to the full queue. The
testing account has no bell.

#### Scenario: R1 an operator's bell lists bookings to prepare and to check

- **GIVEN** one signed case ready to prepare, and one booking prepared by Ella Reyes awaiting a check
- **WHEN** Marco Bautista opens any console page and opens the bell
- **THEN** the bell shows 2, and lists "Prepare booking" and "Check booking" entries whose links open each case at its Booking section

#### Scenario: R5 the maker is not asked to check their own booking

- **GIVEN** a booking Marco Bautista prepared, awaiting a check, and nothing else in the bookings queue
- **WHEN** Marco opens the bell, and Ella Reyes opens hers
- **THEN** Marco's bell shows no waiting case, and Ella's shows 1 with a "Check booking" entry for that case

#### Scenario: R1 officers and approvers see their own waiting work

- **GIVEN** a referred case of Paolo Tan's and a case awaiting approval above Jose Santos's authority
- **WHEN** Paolo opens his bell, and Jose opens his
- **THEN** Paolo's lists the referral with "Recommend a decision" linking to its Referral review section, and Jose's lists the approval with the same reason the approvals queue gives, "Above your approval authority"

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

## MODIFIED Requirements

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
