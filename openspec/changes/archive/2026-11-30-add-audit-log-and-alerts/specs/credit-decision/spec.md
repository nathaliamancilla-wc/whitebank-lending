## ADDED Requirements

### Requirement: The seeded applicants straddle the age boundary

The seed SHALL include applicants under 21 and one aged exactly 21, so the age
knockout can be shown on both sides of its boundary. An applicant under 21
SHALL be declined on age even with a profile that would otherwise score well.

#### Scenario: D2 applicants under 21 are knocked out before any score

- **GIVEN** all simulators answer normally
- **WHEN** Kyla Mendoza (19) applies for ₱30,000 over 12 months, and Paul Villanueva (20) for ₱50,000 over 12 months
- **THEN** both cases are auto-declined with only `AGE_OUT_OF_RANGE`, and neither is scored

#### Scenario: D3 an applicant aged exactly 21 is scored and approved

- **GIVEN** all simulators answer normally
- **WHEN** Ana Dizon (21) applies for ₱60,000 over 12 months with a declared monthly income of ₱40,000
- **THEN** the age rule passes, the score is 713 with grade B, and the case is auto-approved
