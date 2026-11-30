## MODIFIED Requirements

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
