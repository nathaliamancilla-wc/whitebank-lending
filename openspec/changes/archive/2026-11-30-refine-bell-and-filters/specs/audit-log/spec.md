## MODIFIED Requirements

### Requirement: The console shows the audit log to the testing account

The console SHALL show an "Audit log" page to the testing account. Each row
gives the time, the actor's name and role, the case reference linking to the
case, the plain-language action with its code, and the status change. It
SHALL offer the case filter, the user and action filters as the console's
keyboard-usable choice lists, and a way to older entries, and SHALL say that
sign-ins and simulator switches are not recorded.

#### Scenario: B6 Test Admin reads the audit log in the console

- **GIVEN** Test Admin is signed in and cases have history
- **WHEN** they open "Audit log" from the menu
- **THEN** the page lists the newest entries with time, actor and role, a case link, the plain-language action and its code, and the from and to statuses

#### Scenario: B6 Test Admin filters the log in the console

- **GIVEN** Test Admin is on the audit log page
- **WHEN** they choose the user Rina Aquino and apply the filter
- **THEN** only Rina's entries are listed, and clearing the filter lists everything again

#### Scenario: P4 a mistyped filter in the console shows its field error

- **GIVEN** Test Admin is on the audit log page
- **WHEN** they filter by the case "12345"
- **THEN** the page keeps the filter form, shows the API's field error next to the Case filter, and lists no entries

#### Scenario: U2 an audit log that cannot load says so plainly

- **GIVEN** the API fails while Test Admin opens the audit log
- **WHEN** the page loads
- **THEN** it shows the plain "could not be loaded" message with the request ID, and no internals

#### Scenario: B6 the audit filters are the console's choice lists

- **GIVEN** Test Admin is on the audit log page
- **WHEN** they open the User filter by keyboard and choose Rina Aquino, then apply
- **THEN** the User and Action filters behave like every other choice list in the console, and the chosen user is sent with the form

