# simulated-providers Specification

## Purpose

Stands in for the credit bureau, KYC/AML screening and the core bank's
relationship data with simulators that answer from synthetic data, can be
switched to fail on demand, and are clearly labelled as simulated, so the
decision can be built and demonstrated without any real provider.

## Requirements

### Requirement: Simulators answer from the synthetic applicant data

The bureau, KYC/AML and core simulators SHALL answer for each seeded applicant
with the values in docs/domain.md §4 (bureau file depth, monthly obligations,
current default, recent missed payment; sanctions match; years as customer,
stable salary inflow), and for an unknown applicant with no bureau file, no
sanctions match and no relationship. Every response SHALL be marked simulated.

#### Scenario: U3 simulated responses are marked and match the seed

- **GIVEN** all simulators answer normally
- **WHEN** Paolo Tan submits Joel Reyes, ₱200,000 for 36 months, and its decision record is read
- **THEN** the bureau response says thin file, ₱3,500 obligations, no default, no missed payment; AML says no match; core says 2 years and no stable inflow; and each response is marked simulated

### Requirement: Each simulator can be switched to fail on demand

Each simulator SHALL run in one of four modes: `none`, `outage` (fails at
once), `timeout` (gives no answer, and the caller gives up after the timeout,
3 seconds by default) or `malformed` (answers with an unusable reply). Every
failure mode SHALL reach the decision as "provider unavailable", never as an
answer.

#### Scenario: X1 each fault mode makes the provider unavailable

- **GIVEN** the bureau simulator set in turn to `outage`, `timeout` and `malformed`, with the timeout configured to 200 milliseconds for the test
- **WHEN** a decision asks the bureau for a report
- **THEN** each attempt is treated as bureau unavailable, the timeout attempt gives up after about 200 milliseconds, and none produces a bureau answer

#### Scenario: X1 a stuck provider cannot hang a request

- **GIVEN** the default 3-second timeout and the core simulator set to `timeout`
- **WHEN** Paolo Tan submits an application
- **THEN** the response arrives within 5 seconds with the case referred for `CORE_UNAVAILABLE`

### Requirement: Simulator controls

Any signed-in user SHALL be able to read every simulator's mode and set it,
through the API and a "Simulator controls" page in the console labelled as
simulated. Modes live in the running API's memory and start as `none`. An
unknown simulator SHALL get 404 and an unknown mode 400; a request without a
session gets 401.

#### Scenario: X1 a user switches the bureau to outage and back

- **GIVEN** Marco Bautista (loan operations) is signed in
- **WHEN** he reads the simulator modes, sets `bureau` to `outage`, reads them again, then sets it back to `none`
- **THEN** the first read shows `bureau`, `kyc-aml` and `core` all `none`, the second shows `bureau` as `outage`, and each change answers 200 with the new mode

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
- **WHEN** they open "Simulator controls" from the header
- **THEN** the page states the services are simulated, lists the three simulators with their current mode, and changing a mode updates it at the API
