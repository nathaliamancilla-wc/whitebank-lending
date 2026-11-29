# Spec Delta: staff-console

## ADDED Requirements

### Requirement: Deciding again asks for confirmation

On a referral the API says can be decided again, the creating officer's
referral card SHALL explain that a provider was unavailable and offer "Decide
again", which SHALL first show a confirm dialog saying what will happen.
Cancelling SHALL send nothing. Other viewers SHALL see no such button.

#### Scenario: U1 deciding again asks first

- **GIVEN** Paolo Tan's outage referral that the API says can be decided again
- **WHEN** he clicks "Decide again"
- **THEN** a dialog asks him to confirm, and no request is sent until he confirms; confirming sends the request once

#### Scenario: U1 cancelling decide again changes nothing

- **GIVEN** the decide-again dialog is open
- **WHEN** Paolo Tan cancels it
- **THEN** the dialog closes and no request is sent

#### Scenario: X3 the next action points to deciding again

- **GIVEN** Paolo Tan's outage referral that the API says can be decided again
- **WHEN** he opens its case page
- **THEN** the next-action panel tells him a provider was unavailable and that he can decide the case again once it is back, or recommend decline

#### Scenario: R4 only the creating officer sees Decide again

- **GIVEN** an outage referral that can be decided again
- **WHEN** an approver views it, and separately Paolo Tan views a referral that cannot be decided again
- **THEN** neither page shows a "Decide again" button

### Requirement: The decision card shows the replay check and earlier decisions

The decision card SHALL show the replay check the API reports for the latest
decision (identical, or a warning when it is not), and SHALL list earlier
decisions, oldest first, with outcome, reasons and time.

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
