## MODIFIED Requirements

### Requirement: Console sign-in and landing

The staff console SHALL show a sign-in page to anyone without a valid session,
and after sign-in SHALL take each user to their role's queue (the testing
account to Simulator controls, A-68), showing their name, role and a
sign-out control. The page's heading SHALL read "Sign in to WhiteBank
Lending". Choosing a listed demo account SHALL fill in its username and, when
the console is configured with the demo password, that password (A-81).

#### Scenario: R1 each role lands on its own queue

- **GIVEN** the sign-in page
- **WHEN** a loan officer, an approver and a loan operations user each sign in
- **THEN** they land on the referrals, approvals and bookings queue respectively
- **AND** the header shows the signed-in user's display name, role and a sign-out control

#### Scenario: R1 signed-out visitor is sent to sign-in

- **GIVEN** no session cookie
- **WHEN** someone opens any console page other than sign-in
- **THEN** they are redirected to the sign-in page

#### Scenario: R1 expired session in the console is sent to sign-in

- **GIVEN** a browser holding an expired session cookie
- **WHEN** it opens a console page and the API answers 401
- **THEN** the user is redirected to the sign-in page with the message "Your session has expired. Please sign in again."

#### Scenario: R1 demo accounts are labelled

- **GIVEN** the API is reachable and nobody is signed in
- **WHEN** someone opens the sign-in page
- **THEN** the heading reads "Sign in to WhiteBank Lending", and the page lists the seeded demo accounts and states they are demo-only with synthetic data, with Test Admin listed apart from the staff as a testing account (A-67)

#### Scenario: R1 choosing a demo account fills in its username and the demo password

- **GIVEN** the console is configured with the demo password and the API is reachable
- **WHEN** someone opens "Demo accounts" and chooses Rina Aquino
- **THEN** the dialog closes, the username field holds "rina.aquino" and the password field holds the demo password, so "Sign in" signs her in

#### Scenario: R1 without a configured demo password only the username is filled

- **GIVEN** the console has no demo password configured
- **WHEN** someone chooses a demo account
- **THEN** the username is filled in, the password field stays empty, and the dialog says the demo password is not set

#### Scenario: R1 the testing account lands on Simulator controls

- **GIVEN** the sign-in page
- **WHEN** Test Admin signs in
- **THEN** they land on Simulator controls, and the header shows "Test Admin", the role "Test admin" and a sign-out control
