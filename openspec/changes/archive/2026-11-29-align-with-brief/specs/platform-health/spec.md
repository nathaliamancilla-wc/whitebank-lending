## MODIFIED Requirements

### Requirement: Console home page routes by session

The console home page SHALL send a signed-in user to their role's queue and
anyone else to the sign-in page.

#### Scenario: R1 home page routes by session

- **GIVEN** one browser with a valid session and one without
- **WHEN** someone opens the console home page
- **THEN** a signed-in user is sent to their role's queue and anyone else is sent to the sign-in page
