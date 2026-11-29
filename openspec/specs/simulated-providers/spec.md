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
failure mode SHALL reach its caller (the decision, the offer or the booking)
as "provider unavailable", never as an answer.

#### Scenario: X1 each fault mode makes the provider unavailable

- **GIVEN** the bureau simulator set in turn to `outage`, `timeout` and `malformed`, with the timeout configured to 200 milliseconds for the test
- **WHEN** a decision asks the bureau for a report
- **THEN** each attempt is treated as bureau unavailable, the timeout attempt gives up after about 200 milliseconds, and none produces a bureau answer

#### Scenario: X1 a stuck provider cannot hang a request

- **GIVEN** the default 3-second timeout and the core simulator set to `timeout`
- **WHEN** Paolo Tan submits an application
- **THEN** the response arrives within 5 seconds with the case referred for `CORE_UNAVAILABLE`

#### Scenario: X2 a stuck core cannot hang a booking

- **GIVEN** the default 3-second timeout, the core simulator set to `timeout`, and a prepared booking
- **WHEN** a checker approves it
- **THEN** the response arrives within 5 seconds with the case in `BOOKING_FAILED`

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

### Requirement: The simulated core books loans and calculates their schedule

The core simulator SHALL book a loan from a key, principal, tenor and monthly
rate, and answer with an account number, booking date (Philippine time), the
add-on interest rounded half-up once, and the schedule of docs/domain.md §8:
each row's parts are the floor of principal and interest over the tenor, and
the last row absorbs both remainders. Every answer SHALL be marked simulated.

#### Scenario: B3 Joel's counter-offer schedule matches docs/domain.md

- **GIVEN** the core simulator answers normally
- **WHEN** it books ₱120,000 for 36 months at 160 basis points
- **THEN** the interest is 6912000 centavos; rows 1 to 35 each total 525333 centavos and row 36 totals 525345; and the rows sum to 18912000 centavos, the principal plus the interest

#### Scenario: B3 interest is rounded half-up once

- **GIVEN** the core simulator answers normally
- **WHEN** it books 1000050, 1000049 and 1000051 centavos, each for 1 month at 100 basis points (exact interest 10000.50, 10000.49 and 10000.51 centavos)
- **THEN** the interest is 10001, 10000 and 10001 centavos respectively, and each schedule sums exactly to principal plus interest

### Requirement: Booking and disbursement simulators remember their keys

The core, disbursement and e-signature simulators SHALL remember every key
they have completed and answer a repeated key with the original result,
creating nothing new, for as long as the API runs. The disbursement simulator
SHALL answer with a reference, the amount and the time; the e-signature
simulator with an envelope ID and the signing time; each marked simulated.

#### Scenario: B4 the same booking key returns the same account

- **GIVEN** the core simulator booked a loan with key `book-<caseId>`
- **WHEN** it is asked to book with the same key again
- **THEN** it answers with the same account number, booking date and schedule, and holds one account for that key

#### Scenario: B4 the same disbursement key returns the same reference

- **GIVEN** the disbursement simulator disbursed with key `disburse-<caseId>`
- **WHEN** it is asked to disburse with the same key again
- **THEN** it answers with the same reference and holds one disbursement for that key

### Requirement: Write faults can lose the reply after the work is done

For the core booking, disbursement and e-signature simulators, `outage` SHALL
fail before doing anything; `timeout` and `malformed` SHALL complete the work
and remember the key, then give no answer or an unusable one (A-34). The next
call with the same key in mode `none` SHALL return the work already done.

#### Scenario: X2 a timed-out booking was still created

- **GIVEN** the core simulator set to `timeout`
- **WHEN** a booking with key `book-<caseId>` times out, the simulator is set to `none`, and the same key is booked again
- **THEN** the second call answers with an account that the simulator already held after the first call, and it holds one account for the key

#### Scenario: X2 a booking during an outage creates nothing

- **GIVEN** the core simulator set to `outage`
- **WHEN** a booking with key `book-<caseId>` fails
- **THEN** the simulator holds no account for that key
