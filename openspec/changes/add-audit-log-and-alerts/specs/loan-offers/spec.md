## MODIFIED Requirements

### Requirement: An approved case shows its offer

A case in `APPROVED` or any later status SHALL show its offer: amount, tenor,
grade, the monthly add-on rate in basis points from the case's product version
(`v1`: A 120, B 140, C 160; A-76), the interest, the total repayable, and the
estimated monthly and last installment (ADR-001 R8), in integer centavos.
From `SIGNED` on, the offer SHALL be the terms stored when the borrower
signed; `OFFER_DECLINED` shows the declined terms. Earlier statuses SHALL
show no offer.

#### Scenario: B5 Maria's auto-approved case shows its offer

- **GIVEN** Paolo Tan submitted Maria Santos, ₱150,000 for 24 months, and it was auto-approved with grade A
- **WHEN** he reads the case
- **THEN** its offer is amount 15000000 centavos, tenor 24, grade A, rate 120 basis points, interest 4320000 centavos, total repayable 19320000 centavos, and estimated monthly and last installment 805000 centavos each, with no acceptance recorded yet

#### Scenario: B5 a referred or declined case has no offer

- **GIVEN** Paolo Tan has a referred case (Joel Reyes, ₱200,000, 36 months) and an auto-declined case (Ramon Cruz, ₱50,000, 12 months)
- **WHEN** he reads each
- **THEN** neither has an offer

#### Scenario: B5 the offer uses the rates of the case's product version

- **GIVEN** an auto-approved case of product configuration `v1` with grade C, and a case whose product configuration version has no rate table
- **WHEN** each one's offer terms are worked out
- **THEN** the first uses 160 basis points from `v1`'s table, and the second fails instead of being priced with another version's rates

#### Scenario: B3 the estimated installments add up to the total

- **GIVEN** Joel Reyes's approved counter-offer of ₱120,000 for 36 months at grade C (interest ₱69,120.00)
- **WHEN** the offer is read, before and after the borrower signs
- **THEN** the estimated monthly installment is 525333 centavos and the last 525345, and 35 monthly plus the last equal the total repayable 18912000 to the centavo

#### Scenario: B5 the console shows the estimated monthly installment

- **GIVEN** an approved case
- **WHEN** a viewer opens it in the console
- **THEN** the offer's figures include "Est. monthly installment" in pesos, naming the last installment when it differs, and an API that omits the installments still shows the rest of the offer
