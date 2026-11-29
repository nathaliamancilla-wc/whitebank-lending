# Spec Delta: staff-console

## MODIFIED Requirements

### Requirement: The decision card shows the replay check and earlier decisions

The decision card SHALL show the replay check the API reports for the latest
decision (identical, or a warning when it is not), and SHALL list earlier
decisions, oldest first, with outcome, reasons and time. When the API sends no
replay check or no earlier decisions (an API older than the console), the card
SHALL show the rest of the decision without them and SHALL NOT fail.

#### Scenario: D8 the decision card shows an identical replay

- **GIVEN** a case whose decision reports an identical replay
- **WHEN** its case page is shown
- **THEN** the decision card says the stored inputs replay to the identical result with the stored versions

#### Scenario: D8 the decision card warns when a replay differs

- **GIVEN** a case whose decision reports a replay that is not identical
- **WHEN** its case page is shown
- **THEN** the decision card shows a warning that the replay does not match

#### Scenario: D8 the decision card lists an earlier decision

- **GIVEN** a case decided again after an outage, with one earlier decision `REFERRED` for "Credit bureau unavailable"
- **WHEN** its case page is shown
- **THEN** the decision card lists that earlier decision with its outcome, reason label and time

#### Scenario: U2 a case from an older API still shows its decision

- **GIVEN** a referred case whose API answer has no replay check on its decision, no earlier decisions and no "can decide again" flag on its referral part
- **WHEN** an approver opens its case page
- **THEN** the page shows the case with its decision outcome, score and reasons, no replay row, no earlier decisions and no "Decide again" button, and no error page
