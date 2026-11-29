## MODIFIED Requirements

### Requirement: Any approver declines a recommended case with a reason

Any approver other than the recommender SHALL be able to decline a
`PENDING_APPROVAL` case, whatever its amount or grade (A-51), with a decline
reason code from docs/domain.md §6 (A-72) and a reason of 1 to 500 characters
after trimming (A-52). The decision SHALL store the approver, code and reason,
and move the case to `DECLINED`, an end status, with one history entry, in one
transaction.

#### Scenario: V3 Rina confirms an officer's decline

- **GIVEN** Paolo Tan recommended decline on Joel Reyes
- **WHEN** Rina Aquino declines it with reason code `CAPACITY_TO_REPAY` and the reason "Agree: income does not support the loan"
- **THEN** the response is 200 with status `DECLINED`, the approver's decision shows Rina, outcome declined, reason code `CAPACITY_TO_REPAY` with its label and that reason, the newest history entry has action `REFERRAL_DECLINED` from `PENDING_APPROVAL` to `DECLINED`, and the case has no offer

#### Scenario: V4 Jose may decline a case above his authority

- **GIVEN** Paolo Tan recommended approve as requested on Maria Santos, ₱400,000 for 24 months
- **WHEN** Jose Santos declines it with a reason code and a reason
- **THEN** the response is 200 with status `DECLINED`

#### Scenario: V3 a decline needs a reason

- **GIVEN** a case awaiting approval
- **WHEN** Rina Aquino declines it with no reason, with only spaces, and with 501 characters
- **THEN** each response is 400 problem details with an `errors` entry for `reason`, and the case is still `PENDING_APPROVAL`

#### Scenario: V3 a decline needs a known reason code

- **GIVEN** a case awaiting approval
- **WHEN** Rina Aquino declines it with a valid reason and no reason code, then with reason code `NOT_A_CODE`
- **THEN** each response is 400 problem details with an `errors` entry for `reasonCode`, and the case is still `PENDING_APPROVAL`

#### Scenario: V3 the decline reason limit counts the trimmed text

- **GIVEN** a case awaiting approval
- **WHEN** Rina Aquino declines it with a reason of 500 characters with spaces before and after it
- **THEN** the response is 200 with status `DECLINED`, and the stored reason is the 500 characters without the spaces

#### Scenario: B7 approving or declining outside Pending approval is a conflict

- **GIVEN** a case Rina Aquino already approved and a case she already declined
- **WHEN** she approves and declines each again
- **THEN** each response is 409 problem details, and neither case, its history nor its decision changes

#### Scenario: B7 two approvers acting at once apply once

- **GIVEN** a case awaiting approval for ₱150,000
- **WHEN** Rina Aquino approves it and Jose Santos declines it at the same time
- **THEN** exactly one returns 200, the other 409 (never 404, even though the loser can no longer see the case once the other's decision is committed), and the case has one approver's decision and one new history entry matching its final status

#### Scenario: B7 an approver acting on a case another approver decided gets a conflict

- **GIVEN** Rina Aquino approved a case, so Jose Santos can no longer read it
- **WHEN** Jose approves it, then declines it with a reason code and a reason
- **THEN** each response is 409 problem details with the detail "This case is no longer awaiting approval." (naming neither outcome), not 404, and the case is unchanged
- **AND** Jose approving a referred case nobody has recommended on yet gets 404 "Case not found."

### Requirement: Console review actions are confirmed

The console SHALL show the creating officer the recommendation form on a
`REFERRED` case, and an approver Approve and Decline on a `PENDING_APPROVAL`
case, each behind a confirm dialog naming the action and terms; only
confirming sends the request. Approve SHALL be hidden, with a note saying
why, when the API would refuse it for that approver.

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
- **WHEN** she clicks "Approve", cancels, clicks it again and confirms
- **THEN** cancelling sends no request, and confirming approves it and the page shows status Approved and the offer

#### Scenario: U1 declining needs a reason code and a reason before its dialog sends

- **GIVEN** Rina Aquino is on a case awaiting approval in the console
- **WHEN** she types a reason without choosing a reason code, then chooses "Income does not support the repayments", clicks "Decline" and confirms
- **THEN** "Decline" stays disabled until both are given, and confirming sends one decline with that reason code and reason

#### Scenario: V4 Jose sees no Approve button above his authority

- **GIVEN** Jose Santos opens Maria Santos's ₱400,000 case awaiting approval in the console
- **WHEN** the page loads
- **THEN** there is no "Approve" button, a note says the amount is above his approval authority of ₱200,000.00, and "Decline" is shown

### Requirement: The recommender can never approve

The approve and decline actions SHALL refuse the user who made the case's
recommendation with 403 problem details and the detail "You recommended this
case, so another user must approve or decline it.", comparing stored user IDs,
and SHALL change nothing. The database SHALL refuse an approver's decision
whose decider is the recommender.

#### Scenario: R5 a recommender who is also an approver is refused

- **GIVEN** a case awaiting approval whose stored recommendation names Rina Aquino as recommender (set up directly in the database, since roles normally prevent it)
- **WHEN** Rina approves it, then declines it with a reason code and a reason
- **THEN** both responses are 403 with the detail "You recommended this case, so another user must approve or decline it.", the case is still `PENDING_APPROVAL`, and no approval or history entry is added

#### Scenario: R5 the database refuses a decision by the recommender

- **GIVEN** a stored recommendation by Paolo Tan
- **WHEN** a database session inserts an approver's decision for it with Paolo as decider, and another whose case or recommender differs from the recommendation's
- **THEN** each insert fails, and no decision is stored

### Requirement: The database ties an approval to its recommendation

The database SHALL refuse an approver's decision whose outcome or terms do not
follow its recommendation: an approval of a decline recommendation, approved
amount or tenor different from the recommendation's, or a grade different
from the case's latest decision. Stored amounts SHALL be whole pesos. A decline
stored from this change on SHALL carry a decline reason code (A-72).

#### Scenario: B5 the database refuses an approval that does not match its recommendation

- **GIVEN** a stored counter-offer recommendation of ₱150,000 for 24 months on a case decided with grade B, and a stored decline recommendation on another case
- **WHEN** a database session inserts an approval of the counter-offer for 99999999900 centavos, one for 360 months, one with grade A, and an approval of the decline recommendation
- **THEN** each insert fails with an error saying the decision must follow its recommendation, and no approver's decision is stored

#### Scenario: B5 the database refuses odd amounts

- **GIVEN** a referred case
- **WHEN** a database session inserts a counter-offer recommendation of 12000050 centavos, and an approval of 15000050 centavos on a ₱150,000 counter-offer
- **THEN** each insert fails (the recommendation on the whole-pesos check, the approval because it does not follow its recommendation), and nothing is stored

#### Scenario: B5 the database refuses a decline without a reason code

- **GIVEN** a stored decline recommendation by Paolo Tan on a referred case
- **WHEN** a database session inserts Rina Aquino's decline of it with a reason and no decline reason code
- **THEN** the insert fails on the decline reason code check, and no approver's decision is stored
