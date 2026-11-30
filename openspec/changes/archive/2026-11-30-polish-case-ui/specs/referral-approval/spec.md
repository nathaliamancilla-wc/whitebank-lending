## MODIFIED Requirements

### Requirement: Console review actions are confirmed

The console SHALL show the creating officer the recommendation form on a
`REFERRED` case, and an approver on a `PENDING_APPROVAL` case a choice of
Approve or Decline (none chosen at first; Decline reveals its reasons) with
one button, "Approve loan" or "Decline loan". Each opens a confirm dialog
naming the action and terms; only confirming sends. When the API would refuse
approval for that approver, Approve SHALL NOT be offered and a note says why.

#### Scenario: U1 recommending a counter-offer asks for confirmation first

- **GIVEN** Paolo Tan is on his referred Joel Reyes case in the console
- **WHEN** he chooses counter-offer, enters ₱120,000 and 36 months, picks reason "Thin file: reduce exposure", writes a rationale and submits, cancels the dialog, then submits again and confirms
- **THEN** cancelling sends no request, and confirming sends one recommendation and the page shows status Pending approval and the recommendation

#### Scenario: U1 the console asks for a reason before an override is sent

- **GIVEN** Paolo Tan is on his referred case in the console
- **WHEN** he chooses decline and submits without a reason code or rationale
- **THEN** the form shows that both are required and sends no request

#### Scenario: U1 approving asks for confirmation first

- **GIVEN** Rina Aquino is on a case awaiting approval in the console
- **WHEN** she chooses Approve, presses "Approve loan", cancels, presses it again and confirms
- **THEN** cancelling sends no request, and confirming approves it and the page shows status Approved and the offer

#### Scenario: U1 nothing is chosen until the approver chooses

- **GIVEN** Rina Aquino opens a case awaiting approval in the console
- **WHEN** the page loads
- **THEN** neither Approve nor Decline is chosen, the decline reason fields are not shown, and no "Approve loan" or "Decline loan" button can send anything until she chooses

#### Scenario: U1 declining needs a reason code and a reason before its dialog sends

- **GIVEN** Rina Aquino is on a case awaiting approval in the console
- **WHEN** she chooses Decline, types a reason without choosing a reason code, then chooses "Income does not support the repayments", presses "Decline loan" and confirms
- **THEN** the reason fields appear only after she chooses Decline, "Decline loan" stays disabled until both are given, and confirming sends one decline with that reason code and reason

#### Scenario: V4 Jose sees no Approve button above his authority

- **GIVEN** Jose Santos opens Maria Santos's ₱400,000 case awaiting approval in the console
- **WHEN** the page loads
- **THEN** there is no Approve choice and no "Approve loan" button, a note says the amount is above his approval authority of ₱200,000.00, and Decline is shown as the chosen option with its reason fields
