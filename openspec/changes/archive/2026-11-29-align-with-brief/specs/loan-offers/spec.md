## MODIFIED Requirements

### Requirement: An approved case shows its offer

A case in `APPROVED` or any later status SHALL show its offer: amount and
tenor, the decision's grade, the monthly add-on rate for that grade in basis
points from the case's product configuration version (`v1`: A 120, B 140, C
160; A-76), the add-on interest and the total repayable, all
money in integer centavos. From `SIGNED` on, the offer shown SHALL be the
terms stored when the borrower signed; an `OFFER_DECLINED` case shows the
terms that were declined. Earlier statuses SHALL show no offer.

#### Scenario: B5 Maria's auto-approved case shows its offer

- **GIVEN** Paolo Tan submitted Maria Santos, ₱150,000 for 24 months, and it was auto-approved with grade A
- **WHEN** he reads the case
- **THEN** its offer is amount 15000000 centavos, tenor 24, grade A, rate 120 basis points, interest 4320000 centavos and total repayable 19320000 centavos, with no acceptance recorded yet

#### Scenario: B5 a referred or declined case has no offer

- **GIVEN** Paolo Tan has a referred case (Joel Reyes, ₱200,000, 36 months) and an auto-declined case (Ramon Cruz, ₱50,000, 12 months)
- **WHEN** he reads each
- **THEN** neither has an offer

#### Scenario: B5 the offer uses the rates of the case's product version

- **GIVEN** an auto-approved case of product configuration `v1` with grade C, and a case whose product configuration version has no rate table
- **WHEN** each one's offer terms are worked out
- **THEN** the first uses 160 basis points from `v1`'s table, and the second fails instead of being priced with another version's rates
