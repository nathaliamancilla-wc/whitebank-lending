# Spec Delta: simulated-providers

## MODIFIED Requirements

### Requirement: Simulator controls

Only the testing account (`TEST_ADMIN`, A-65) SHALL read and set each
simulator's mode, through the API and a "Simulator controls" page labelled
as simulated; staff roles SHALL get 403. The simulators are `bureau`,
`kyc-aml`, `core`, `e-signature` and `disbursement`; modes live in the API's
memory and start as `none`. An unknown simulator gets 404, an unknown mode
400, and no session 401.

#### Scenario: X1 a user switches the bureau to outage and back

- **GIVEN** Test Admin is signed in
- **WHEN** they read the simulator modes, set `bureau` to `outage`, read them again, then set it back to `none`
- **THEN** the first read shows `bureau`, `kyc-aml`, `core`, `e-signature` and `disbursement` all `none`, the second shows `bureau` as `outage`, and each change answers 200 with the new mode

#### Scenario: X2 a user switches the disbursement service to timeout

- **GIVEN** Test Admin is signed in
- **WHEN** they set `disbursement` to `timeout` and then `e-signature` to `outage`
- **THEN** each change answers 200 with the new mode and a read shows both

#### Scenario: X1 invalid simulator settings are refused

- **GIVEN** Test Admin is signed in
- **WHEN** they set an unknown simulator `weather` to `outage`, sets `bureau` to `slow`, and sends a mode change as form data; and an anonymous client reads the modes
- **THEN** the responses are 404, 400 with an `errors` entry for `fault`, 415, and 401, and no mode changes

#### Scenario: X1 modes start as none on a fresh API

- **GIVEN** an API instance whose bureau was set to `outage`
- **WHEN** a new API instance starts
- **THEN** the new instance reports every simulator as `none`

#### Scenario: U3 console simulator controls are labelled simulated

- **GIVEN** Test Admin is signed in to the console
- **WHEN** they open "Simulator controls" from the Testing group of the menu
- **THEN** the page states the services are simulated, lists the five simulators with their current mode, and changing a mode updates it at the API

#### Scenario: R4 staff roles cannot read or change simulator modes

- **GIVEN** Paolo Tan (loan officer), Rina Aquino (approver) and Marco Bautista (loan operations) are each signed in
- **WHEN** each reads the simulator modes and tries to set `bureau` to `outage`
- **THEN** every response is 403 problem details, and a read by Test Admin still shows `bureau` as `none`
