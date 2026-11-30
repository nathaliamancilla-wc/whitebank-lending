# loan-applications Specification

## Purpose

Lets a loan officer capture a personal loan application for a seeded applicant,
checks it against the product limits in the API, and saves it as a case exactly
once, so every later step starts from valid, persisted data.

## Requirements

### Requirement: Seeded applicants are offered

The system SHALL provide the nine synthetic applicants in docs/domain.md §4,
each with an ID, full name and birth date matching the age shown there, and
SHALL list them to loan officers only. Approvers and loan operations SHALL get
403.

#### Scenario: A1 loan officer sees the seeded applicants

- **GIVEN** a freshly reset and seeded database and Paolo Tan (loan officer) signed in
- **WHEN** he asks for the applicant list
- **THEN** the response is 200 with exactly nine applicants: Maria Santos, Joel Reyes, Ramon Cruz, Lito Garcia, Bea Flores, Nico Ramos, Kyla Mendoza, Paul Villanueva and Ana Dizon, each with an ID, full name and birth date
- **AND** on 1 December 2026 their ages from those birth dates are 34, 27, 41, 67, 30, 38, 19, 20 and 21

#### Scenario: R4 other roles cannot list applicants

- **GIVEN** Rina Aquino (approver) or Marco Bautista (loan operations) is signed in
- **WHEN** either asks for the applicant list
- **THEN** each response is 403 problem details

### Requirement: Valid application is saved as a Submitted case

A loan officer SHALL be able to submit an application naming a seeded
applicant, an amount in centavos, a tenor in months and a declared monthly
income in centavos. When valid, the system SHALL save one case in status
`SUBMITTED` for personal loan product `PL` configuration `v1`, recording the
officer from the session as its creator, then decide it in the same request
(credit-decision spec), and SHALL answer 201 with the case as it stands after
the decision.

#### Scenario: A1 valid application saves as Submitted

- **GIVEN** Paolo Tan (loan officer) is signed in
- **WHEN** he submits Maria Santos, `amountCentavos` 15000000, `tenorMonths` 24 and `declaredMonthlyIncomeCentavos` 8500000 with a new idempotency key
- **THEN** the response is 201 with the case: an ID, a reference of the form `PL-` followed by at least six digits (zero-padded), product `PL` `v1`, the applicant, the three amounts as JSON numbers, and Paolo Tan as creator
- **AND** its history's first entry records the move to `SUBMITTED`, and its status is the decision's outcome (`APPROVED` for this application)

#### Scenario: A1 the product limits are inclusive

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits Maria Santos at each edge: ₱20,000 for 6 months, and ₱500,000 for 36 months (`amountCentavos` 2000000 and 50000000)
- **THEN** each response is 201 and each case's history starts with the move to `SUBMITTED`

#### Scenario: R6 the creator comes from the session

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits a valid application with an extra `createdBy` field naming Andrea Lim
- **THEN** the response is 400 problem details for the undeclared field and no case is saved
- **AND** a valid submission without it records Paolo Tan as creator

#### Scenario: R4 only loan officers can submit applications

- **GIVEN** Rina Aquino (approver) or Marco Bautista (loan operations) is signed in
- **WHEN** either submits a valid application
- **THEN** each response is 403 problem details and no case or history entry is saved

### Requirement: Applications must be sent as JSON

The submit endpoint SHALL accept `Content-Type: application/json` only. Any
other content type, or none, SHALL get 415 problem details titled
"Unsupported content type" (detail as in the api-errors spec) before the body
is validated, and nothing SHALL be saved.

#### Scenario: P4 non-JSON application is refused with 415

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits an otherwise valid application form-encoded, then as plain text, then with no content type
- **THEN** each response is 415 problem details titled "Unsupported content type", and no case or history entry is saved

### Requirement: Invalid application is rejected with field errors

The API SHALL reject an application whose amount is outside ₱20,000–₱500,000
or not whole pesos, whose tenor is outside 6–36 or not a whole number, whose
declared monthly income is outside ₱1–₱10,000,000 or not whole pesos, whose
applicant is not a seeded applicant, or with any field missing or of the wrong
type, with 400 problem details naming each failing field. Nothing SHALL be saved.

#### Scenario: A2 amount outside the limits is rejected

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits `amountCentavos` 1999900 (₱19,999), then 50000100 (₱500,001), each otherwise valid
- **THEN** each response is 400 problem details with an `errors` entry for `amountCentavos` whose message states the ₱20,000 to ₱500,000 range
- **AND** the number of cases and history entries is unchanged

#### Scenario: A2 tenor outside the limits is rejected

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits `tenorMonths` 5, then 37, then 12.5, each otherwise valid
- **THEN** each response is 400 problem details with an `errors` entry for `tenorMonths` whose message states the 6 to 36 months range
- **AND** no case is saved

#### Scenario: A2 money that is not whole pesos or not an integer is rejected

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits `amountCentavos` 15000050 (₱150,000.50), then 15000000.5, then the string "15000000"; and separately `declaredMonthlyIncomeCentavos` 8500050, 0 and 1000000100 (₱10,000,001)
- **THEN** each response is 400 problem details with an `errors` entry for that field, and no case is saved

#### Scenario: A2 missing field is rejected

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits an application without `applicantId`, then without `amountCentavos`, then without `tenorMonths`, then without `declaredMonthlyIncomeCentavos`, then an empty object
- **THEN** each response is 400 problem details with an `errors` entry for every missing field, and no case is saved

#### Scenario: A2 unknown applicant is rejected

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits an otherwise valid application whose `applicantId` is a well-formed UUID of no seeded applicant, then one that is not a UUID
- **THEN** each response is 400 problem details with an `errors` entry for `applicantId`, and no case is saved

### Requirement: Submitting an application is idempotent

Each submission SHALL carry an `Idempotency-Key` header of 8–64 letters, digits
and hyphens, unique per loan officer. A repeat with the same key and the same
body SHALL return the original case, as it now stands, with 200 and save
nothing new (no new case, decision or history entry). The same key with a
different body SHALL get 422 and save nothing. A missing or malformed key
SHALL get 400 naming `Idempotency-Key`.

#### Scenario: A1 repeated submission returns the same case

- **GIVEN** Paolo Tan submitted a valid application with key `k-0001-abcd` and got 201
- **WHEN** he sends the identical request again; and, separately, sends three identical requests with the new key `k-0005-abcd` at the same time
- **THEN** the repeat of `k-0001-abcd` is 200 with the same case ID, reference and status
- **AND** of the three simultaneous requests exactly one is 201 and the others are 200, all with the same case ID
- **AND** exactly one case, one decision record and two history entries (submitted, then decided) exist for each key

#### Scenario: A1 same key with a different body is refused

- **GIVEN** Paolo Tan submitted a valid application with key `k-0002-abcd`
- **WHEN** he sends key `k-0002-abcd` with a different amount
- **THEN** the response is 422 problem details with the detail "This Idempotency-Key was already used for a different application." and no case is saved

#### Scenario: A1 keys are scoped to the officer

- **GIVEN** Paolo Tan submitted a valid application with key `k-0003-abcd`
- **WHEN** Andrea Lim submits a valid application with the same key
- **THEN** her response is 201 with a new case created by her

#### Scenario: A2 missing or malformed idempotency key is rejected

- **GIVEN** Paolo Tan is signed in
- **WHEN** he submits a valid application with no `Idempotency-Key`, then with `Idempotency-Key: short`, then with a 65-character key, then with `Idempotency-Key: has space!`
- **THEN** each response is 400 problem details with an `errors` entry for `Idempotency-Key`, and no case is saved

#### Scenario: A2 a key from a rejected submission stays unused

- **GIVEN** Paolo Tan's submission with key `k-0004-abcd` was rejected with 400 for an out-of-limit amount
- **WHEN** he resubmits with the same key and a valid amount
- **THEN** the response is 201 and one case is saved

### Requirement: Loan officers list their own applications

A loan officer SHALL be able to list the cases they created, newest first, with
each case's ID, reference, status, applicant name, amount in centavos, tenor
and creation time. Cases created by other officers SHALL NOT appear. The
testing account SHALL get every case in the same shape, newest first (A-68).
Approvers and loan operations SHALL get 403.

#### Scenario: A3 officer sees only their own cases, newest first

- **GIVEN** Paolo Tan created two cases and Andrea Lim created one
- **WHEN** Paolo lists his applications
- **THEN** the response is 200 with exactly his two cases, the most recent first, and a count of 2

#### Scenario: R4 other roles cannot list applications

- **GIVEN** Rina Aquino (approver) or Marco Bautista (loan operations) is signed in
- **WHEN** either asks for the application list
- **THEN** each response is 403 problem details

#### Scenario: R4 the testing account lists every case

- **GIVEN** Paolo Tan created two cases and Andrea Lim created one
- **WHEN** Test Admin lists the applications
- **THEN** the response is 200 with all three cases, the most recent first, and a count of 3

### Requirement: Console application form

The console SHALL give loan officers a "New application" form and a "My
applications" list, linked from the navigation menu. The form SHALL take the applicant
from the seeded list and amounts in pesos, show each field error next to its
field in plain language (the API's message when the API rejects it), and SHALL
NOT submit twice while a submission is in flight. Applicant data SHALL be
labelled as synthetic.

#### Scenario: U2 out-of-limit amount shows a readable error

- **GIVEN** Paolo Tan on the "New application" form
- **WHEN** he enters ₱600,000 and submits
- **THEN** the amount field shows a message stating the ₱20,000 to ₱500,000 range, and no request creates a case

#### Scenario: U2 API field errors appear next to their fields

- **GIVEN** the form is submitted and the API answers 400 with an `errors` entry for `tenorMonths`
- **WHEN** the response arrives
- **THEN** the API's message is shown next to the tenor field, and other problem details show their `detail` in an alert

#### Scenario: A1 successful submission opens the new case

- **GIVEN** Paolo Tan fills the form validly
- **WHEN** he submits and the API answers 201
- **THEN** the console opens that case's detail page showing the case with its decided status and decision

#### Scenario: A1 double-click submits once

- **GIVEN** Paolo Tan fills the form validly
- **WHEN** he clicks Submit twice quickly
- **THEN** the console sends one request, or repeats with the same idempotency key, and one case is created

#### Scenario: A3 My applications lists the officer's cases

- **GIVEN** Paolo Tan has two cases
- **WHEN** he opens "My applications"
- **THEN** the page lists both, newest first, each with its reference, applicant, amount in pesos, tenor, status and a link to the case
- **AND** an officer with no cases sees "No applications yet" instead of an empty table

#### Scenario: U3 synthetic applicant data is labelled

- **GIVEN** a loan officer on the "New application" form or on a case detail page
- **WHEN** the page shows applicant data
- **THEN** it carries the label "Synthetic data: demo applicants only"

#### Scenario: R4 only loan officers see the application links

- **GIVEN** a loan officer, an approver and a loan operations user each signed in
- **WHEN** each looks at the console navigation menu
- **THEN** only the loan officer sees "My applications" and "New application"
