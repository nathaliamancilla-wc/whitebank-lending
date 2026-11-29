# Spec Delta: loan-applications

## MODIFIED Requirements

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
