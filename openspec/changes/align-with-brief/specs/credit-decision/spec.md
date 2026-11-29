## ADDED Requirements

### Requirement: A decided case shows the provider data its decision used

The case view's decision SHALL show what each simulated provider returned for
that decision, read from the stored inputs snapshot: the bureau's file depth,
monthly obligations in centavos, existing-default and recent-missed-payment
flags; the KYC/AML sanctions result; and the core's years as customer and
stable salary inflow. A provider that was unavailable SHALL show no data. The
data SHALL be labelled simulated.

#### Scenario: D8 Joel's referral shows the bureau, screening and core data

- **GIVEN** Paolo Tan submitted Joel Reyes, ₱200,000 for 36 months, income ₱45,000, and it was referred
- **WHEN** he reads the case
- **THEN** its decision's provider data shows a `THIN` bureau file with 350000 centavos of monthly obligations, no existing default and no recent missed payment, no sanctions match, and 2 years as a customer without a stable salary inflow, marked simulated

#### Scenario: X1 an unavailable provider shows no data

- **GIVEN** the bureau simulator is set to outage and Paolo Tan submits Maria Santos, ₱150,000 for 24 months
- **WHEN** he reads the referred case
- **THEN** its decision's bureau data is absent and marked unavailable, while the KYC/AML and core data are shown

#### Scenario: V1 the console shows the provider data, labelled simulated

- **GIVEN** Paolo Tan opens his referred Joel Reyes case in the console
- **WHEN** the page loads
- **THEN** the decision's Providers list shows, under each provider, what it returned ("Thin file", "₱3,500.00 a month in obligations", "No sanctions match", "2 years as a customer"), next to the label "Simulated provider data"
