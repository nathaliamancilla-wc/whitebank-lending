## MODIFIED Requirements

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
