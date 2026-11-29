# Spec Delta: simulated-providers

## MODIFIED Requirements

### Requirement: Simulator controls

Any signed-in user SHALL be able to read every simulator's mode and set it,
through the API and a "Simulator controls" page in the console labelled as
simulated. The simulators are `bureau`, `kyc-aml`, `core`, `e-signature` and
`disbursement`. Modes live in the running API's memory and start as `none`.
An unknown simulator SHALL get 404 and an unknown mode 400; a request without
a session gets 401.

#### Scenario: X1 a user switches the bureau to outage and back

- **GIVEN** Marco Bautista (loan operations) is signed in
- **WHEN** he reads the simulator modes, sets `bureau` to `outage`, reads them again, then sets it back to `none`
- **THEN** the first read shows `bureau`, `kyc-aml`, `core`, `e-signature` and `disbursement` all `none`, the second shows `bureau` as `outage`, and each change answers 200 with the new mode

#### Scenario: X2 a user switches the disbursement service to timeout

- **GIVEN** Ella Reyes (loan operations) is signed in
- **WHEN** she sets `disbursement` to `timeout` and then `e-signature` to `outage`
- **THEN** each change answers 200 with the new mode and a read shows both

#### Scenario: X1 invalid simulator settings are refused

- **GIVEN** Rina Aquino is signed in
- **WHEN** she sets an unknown simulator `weather` to `outage`, sets `bureau` to `slow`, and sends a mode change as form data; and an anonymous client reads the modes
- **THEN** the responses are 404, 400 with an `errors` entry for `fault`, 415, and 401, and no mode changes

#### Scenario: X1 modes start as none on a fresh API

- **GIVEN** an API instance whose bureau was set to `outage`
- **WHEN** a new API instance starts
- **THEN** the new instance reports every simulator as `none`

#### Scenario: U3 console simulator controls are labelled simulated

- **GIVEN** any signed-in user in the console
- **WHEN** they open "Simulator controls" from the Demo tools group of the menu
- **THEN** the page states the services are simulated, lists the five simulators with their current mode, and changing a mode updates it at the API
