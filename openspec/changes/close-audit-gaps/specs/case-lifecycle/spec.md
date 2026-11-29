# Spec Delta: case-lifecycle

## ADDED Requirements

### Requirement: A referred case moves to a decision only by deciding again

Deciding an outage referral again (X3) SHALL be the only way a `REFERRED`
case moves to `APPROVED`, `AUTO_DECLINED` or back to `REFERRED`. Any other
status change along those moves SHALL be refused as a conflict and change
nothing, like any transition not listed in docs/domain.md §9.

#### Scenario: B7 a referred case moves to a decision only by deciding again

- **GIVEN** a case in status `REFERRED`
- **WHEN** a change to `APPROVED`, `AUTO_DECLINED`, `REFERRED`, `SIGNED` or `BOOKED` is attempted as anything other than deciding the case again
- **THEN** each is refused as a conflict, the case is still `REFERRED`, and its history has no new entry

#### Scenario: B7 deciding again moves a referred case along its own transitions

- **GIVEN** three cases in status `REFERRED`
- **WHEN** each is moved as a decide-again to `APPROVED`, `AUTO_DECLINED` and `REFERRED` respectively
- **THEN** each move is applied with one history entry from `REFERRED`
