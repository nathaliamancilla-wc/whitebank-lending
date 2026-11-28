# Spec Delta

## MODIFIED Requirements

### Requirement: The pre-booking checklist reflects the stored records

A case in `APPROVED` or a later status SHALL show a pre-booking checklist of
three items, each with whether it passes as the API sees it: decision or
approval complete (an automated approval, or an approver's approval of a
referral), offer accepted, documents signed. Each item SHALL be computed from
the stored decision, approval and signature records, never from the request.

#### Scenario: B1 a signed case passes every checklist item

- **GIVEN** Paolo Tan's auto-approved Maria Santos case, ₱150,000 for 24 months, which the simulated borrower accepted and signed
- **WHEN** Marco Bautista (loan operations) reads the case
- **THEN** its checklist shows "Decision or approval complete", "Offer accepted" and "Documents signed", each passing

#### Scenario: B1 an unsigned case fails the signature items

- **GIVEN** Paolo Tan's auto-approved case that the borrower has not answered yet
- **WHEN** Marco Bautista reads it
- **THEN** its checklist shows the decision item passing and "Offer accepted" and "Documents signed" not passing

#### Scenario: B1 an approved referral passes the decision item

- **GIVEN** Joel Reyes's referral approved by Rina Aquino as a counter-offer of ₱120,000 for 36 months, then accepted and signed
- **WHEN** Marco Bautista reads the case and prepares its booking, confirming all three items
- **THEN** every checklist item passes and the response is 200 with status `PENDING_BOOKING_CHECK`

## ADDED Requirements

### Requirement: An approved referral books at its approved terms

Booking an approved referral SHALL use the signed offer's terms, never the
requested amount and tenor.

#### Scenario: B3 Joel's counter-offer schedule reconciles to the centavo

- **GIVEN** Joel Reyes's signed counter-offer of ₱120,000 for 36 months at grade C, prepared by Marco Bautista
- **WHEN** Ella Reyes approves the booking
- **THEN** the loan account has principal 12000000, interest 6912000 and total 18912000 centavos at 160 basis points over 36 months; rows 1 to 35 each total 525333 centavos and row 36 totals 525345; the rows sum exactly to the account's totals; and one disbursement of 12000000 centavos is recorded
