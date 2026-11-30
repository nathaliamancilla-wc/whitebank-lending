# loan-offers Specification

## Purpose

Turns an approved case into an offer at the approved amount, tenor and grade
rate, and records the simulated borrower's answer: acceptance with an
e-signature, or a decline that closes the case.

## Requirements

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

### Requirement: The simulated borrower accepts and e-signs the offer

The loan officer who created an `APPROVED` case SHALL be able to record that
the borrower accepted the offer and e-signed it; the API SHALL check the
creator itself (A-54). The e-signature service SHALL be called, then the case
SHALL move to `SIGNED` with one history entry `OFFER_ACCEPTED_AND_SIGNED`, and
the offer terms, envelope ID and signing time SHALL be stored in the same
transaction. The response is 200 with the case.

#### Scenario: B6 acceptance and signature move the case to Signed

- **GIVEN** Paolo Tan's auto-approved case for Maria Santos, ₱150,000 for 24 months
- **WHEN** he records the simulated borrower's acceptance and signature
- **THEN** the response is 200 with status `SIGNED`, the offer shows the stored terms with a simulated envelope ID and signing time, and the newest history entry has actor Paolo Tan, action `OFFER_ACCEPTED_AND_SIGNED`, from `APPROVED` to `SIGNED`

#### Scenario: B6 a stored signature cannot be changed or removed

- **GIVEN** a signed case
- **WHEN** a database session tries to update its stored offer terms, delete the signature record, and truncate the signature table
- **THEN** each statement fails with an error saying the table is append-only, and the record is unchanged

#### Scenario: B7 acceptance outside Approved is a conflict

- **GIVEN** Paolo Tan has a case already `SIGNED` and a referred case
- **WHEN** he records acceptance on each
- **THEN** each response is 409 problem details, neither case changes, and no history entry or signature is added

#### Scenario: R4 only the creating officer records the borrower's answer

- **GIVEN** Paolo Tan's auto-approved case
- **WHEN** Andrea Lim (loan officer) records acceptance on it, and Marco Bautista (loan operations) and Rina Aquino (approver) each call the same endpoint
- **THEN** Andrea gets 404 "Case not found.", Marco and Rina get 403, and the case is still `APPROVED` with no new history

#### Scenario: P4 acceptance takes an empty JSON body only

- **GIVEN** Paolo Tan's auto-approved case
- **WHEN** he records acceptance with a form-encoded body, and again with a JSON body containing `amountCentavos`
- **THEN** the responses are 415 and 400, and the case is still `APPROVED`

### Requirement: An unavailable e-signature service leaves the offer open

If the e-signature service fails (outage, timeout or unusable reply), the case
SHALL stay `APPROVED` with no history entry and no stored signature, and the
response SHALL be 503 problem details with the detail "The e-signature service
is unavailable. Try again.". A later attempt SHALL reuse the same
server-derived key, so a signature the service completed before its reply was
lost is returned, not repeated.

#### Scenario: U2 e-signature outage keeps the case Approved

- **GIVEN** the e-signature simulator is set to `outage` and Paolo Tan has an auto-approved case
- **WHEN** he records acceptance
- **THEN** the response is 503 with the detail "The e-signature service is unavailable. Try again.", the case is still `APPROVED`, and its history and offer are unchanged

#### Scenario: U2 a retry after a lost e-signature reply returns the original envelope

- **GIVEN** the e-signature simulator is set to `timeout`, and Paolo Tan's acceptance on his approved case was answered 503
- **WHEN** the simulator is set back to `none` and he records acceptance again
- **THEN** the case is `SIGNED` and its envelope ID is the one the simulator created during the timed-out attempt

### Requirement: The simulated borrower declines the offer

The loan officer who created an `APPROVED` case SHALL be able to record that
the borrower declined the offer; the API SHALL check the creator itself
(A-54). The case SHALL move to `OFFER_DECLINED`, an end status, with one
history entry `OFFER_DECLINED`, and no signature SHALL be stored. Outside
`APPROVED` the request SHALL be refused with 409.

#### Scenario: B6 a declined offer closes the case

- **GIVEN** Paolo Tan's auto-approved case for Maria Santos
- **WHEN** he records the borrower's decline
- **THEN** the response is 200 with status `OFFER_DECLINED` and a history entry `OFFER_DECLINED` from `APPROVED`, and a later acceptance on it gets 409

#### Scenario: B7 declining outside Approved is a conflict

- **GIVEN** Paolo Tan has a signed case, a referred case and a case whose offer was already declined
- **WHEN** he records a decline on each
- **THEN** each response is 409 problem details and none of the cases changes

#### Scenario: R4 only the creating officer records the decline

- **GIVEN** Paolo Tan's auto-approved case
- **WHEN** Andrea Lim (loan officer) records a decline on it, and Marco Bautista (loan operations) and Rina Aquino (approver) each call the decline endpoint
- **THEN** Andrea gets 404 "Case not found.", Marco and Rina get 403, and the case is still `APPROVED` with no new history

#### Scenario: R4 the approver who approved a referral cannot answer for the borrower

- **GIVEN** Rina Aquino approved Paolo Tan's referred case, so she can still read it
- **WHEN** she records acceptance and decline on it
- **THEN** both responses are 403 and the case is still `APPROVED`

### Requirement: Console borrower actions are labelled simulated and confirmed

On an `APPROVED` case, the console SHALL show its creating officer a panel
labelled "Simulated borrower action" with "Accept offer and e-sign" and
"Decline offer". Each SHALL open a confirm dialog naming the action and the
offer; only confirming sends the request.

#### Scenario: U1 accepting the offer asks for confirmation first

- **GIVEN** Paolo Tan is on his auto-approved case's page in the console
- **WHEN** he clicks "Accept offer and e-sign", then "Cancel" in the dialog, then clicks it again and confirms
- **THEN** cancelling sends no request and leaves the page unchanged, and confirming records the acceptance and the page shows status Signed

#### Scenario: U3 the borrower panel says it is simulated

- **GIVEN** Paolo Tan opens his auto-approved case in the console
- **WHEN** the page loads
- **THEN** the panel holding the borrower actions is labelled "Simulated borrower action" and shows the offer's amount, tenor, rate, interest and total in pesos

### Requirement: An approved referral's offer uses the approved terms

The offer of an approved referral SHALL be the approver's approved amount and
tenor (as requested, or the counter-offer) at the rate of the decision's
grade (A-56), not the requested terms. A case awaiting approval or declined
by an approver SHALL show no offer.

#### Scenario: B5 an approved counter-offer becomes the offer

- **GIVEN** Paolo Tan recommended a counter-offer of ₱120,000 for 36 months on Joel Reyes (requested ₱200,000, grade C) and Rina Aquino approved it
- **WHEN** Paolo reads the case
- **THEN** its offer is amount 12000000 centavos, tenor 36, grade C, rate 160 basis points, interest 6912000 centavos and total repayable 18912000 centavos, with no acceptance recorded yet

#### Scenario: B5 a case awaiting approval or declined by the approver has no offer

- **GIVEN** a case awaiting approval and a case an approver declined
- **WHEN** their creating officer reads each
- **THEN** neither has an offer

#### Scenario: B5 the signed counter-offer keeps its terms

- **GIVEN** Joel Reyes's approved counter-offer of ₱120,000 for 36 months
- **WHEN** Paolo Tan records the simulated borrower's acceptance and signature
- **THEN** the response is 200 with status `SIGNED` and the stored offer is amount 12000000 centavos, tenor 36, rate 160 basis points, interest 6912000 centavos
