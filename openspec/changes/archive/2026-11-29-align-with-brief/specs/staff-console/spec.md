## ADDED Requirements

### Requirement: History names the simulated services

The case history's plain-language labels SHALL name the core and the
disbursement as simulated for the booking and disbursement entries, so the
audit trail never reads as a live integration.

#### Scenario: U3 booking history entries say simulated

- **GIVEN** a case that was booked and disbursed, and a case whose booking failed at the core
- **WHEN** a viewer opens each history
- **THEN** the entries read "Loan booked in the simulated core", "Loan disbursed (simulated)" and "Booking failed at the simulated core", each still with its recorded action code
