# referral-approval Specification

## Purpose

Takes a referred case through human review with segregation of duties: the
loan officer reviews it and recommends, overrides carry a recorded reason, and
an approver with enough authority approves it or any approver declines it.

## Requirements

### Requirement: A referred case shows what the reviewer needs

A case whose decision referred it SHALL show a referral part: the automated
recommendation (approve the requested amount and tenor), whether its grade is
approvable (A–C), the officer's recommendation (or none) and the approver's
decision (or none). With the case's applicant data and decision (score,
grade, rule results, reason codes as the referral triggers) this is the
reviewer's view.

#### Scenario: V1 the officer sees everything needed to review Joel's referral

- **GIVEN** Paolo Tan submitted Joel Reyes, ₱200,000 for 36 months, income ₱45,000, and it was referred
- **WHEN** he reads the case
- **THEN** it shows the applicant's name and birth date, the amount, tenor and income, the decision with score 612, grade C, DTI 27.2%, each knockout rule's result and reason codes `SCORE_GREY_ZONE` and `THIN_FILE` with labels
- **AND** its referral part shows the automated recommendation "approve as requested" for 20000000 centavos over 36 months, an approvable grade, and no recommendation or approval yet

#### Scenario: V1 an auto-decided case has no referral part

- **GIVEN** Paolo Tan has an auto-approved case (Maria Santos, ₱150,000, 24 months) and an auto-declined case (Ramon Cruz, ₱50,000, 12 months)
- **WHEN** he reads each
- **THEN** neither has a referral part

#### Scenario: A3 an approved referral reads the same after a restart

- **GIVEN** Paolo Tan recommended a counter-offer on Joel Reyes and Rina Aquino approved it
- **WHEN** Rina reads the case from a newly started API instance
- **THEN** its referral part (automated recommendation, recommendation with reason code, label and rationale, approval) and its history equal what the approval returned

#### Scenario: V1 console shows the referral trigger and the recommendation form

- **GIVEN** Paolo Tan opens his referred Joel Reyes case in the console
- **WHEN** the page loads
- **THEN** a "Referral review" section lists why it was referred (the labels of `SCORE_GREY_ZONE` and `THIN_FILE`), the automated recommendation "Approve as requested: ₱200,000.00 for 36 months", and a form to recommend approve as requested, counter-offer or decline

### Requirement: The creating officer recommends on a referred case

The loan officer who created a `REFERRED` case SHALL be able to recommend
approve as requested, a counter-offer or decline. The recommendation SHALL be
stored with the officer, terms, reason code and rationale, and the case SHALL
move to `PENDING_APPROVAL` with one history entry, in one transaction. The
response is 200 with the case.

#### Scenario: V2 approve as requested needs no reason

- **GIVEN** Paolo Tan's referred case for Maria Santos, ₱400,000 for 24 months (grade B)
- **WHEN** he recommends approve as requested with no reason code and no rationale
- **THEN** the response is 200 with status `PENDING_APPROVAL`, the recommendation shows approve as requested for 40000000 centavos over 24 months by Paolo, and the newest history entry has actor Paolo, action `RECOMMENDED_APPROVE_AS_REQUESTED`, from `REFERRED` to `PENDING_APPROVAL`

#### Scenario: V2 a counter-offer with a reason code and rationale is stored

- **GIVEN** Paolo Tan's referred case for Joel Reyes, ₱200,000 for 36 months
- **WHEN** he recommends a counter-offer of 12000000 centavos over 36 months with reason code `THIN_FILE_REDUCE_EXPOSURE` and rationale "Thin file: start with a smaller loan"
- **THEN** the response is 200 with status `PENDING_APPROVAL`, the recommendation shows the counter-offer terms, the reason code with its label and the rationale, and the newest history entry has action `RECOMMENDED_COUNTER_OFFER`

#### Scenario: V2 a decline recommendation with a reason is stored

- **GIVEN** Paolo Tan's referred case for Joel Reyes, ₱200,000 for 36 months
- **WHEN** he recommends decline with reason code `INCOME_NOT_SUFFICIENT` and a rationale
- **THEN** the response is 200 with status `PENDING_APPROVAL` and the newest history entry has action `RECOMMENDED_DECLINE`

#### Scenario: R4 only the creating officer recommends

- **GIVEN** Paolo Tan's referred case
- **WHEN** Andrea Lim (loan officer) recommends on it, and Rina Aquino (approver) and Marco Bautista (loan operations) each call the recommendation endpoint
- **THEN** Andrea gets 404 "Case not found.", Rina and Marco get 403, and the case is still `REFERRED` with no new history

#### Scenario: B7 recommending outside Referred is a conflict

- **GIVEN** Paolo Tan has an auto-approved case and a referred case he already recommended on
- **WHEN** he recommends approve as requested on each
- **THEN** each response is 409 problem details, and neither case, its history nor its recommendation changes

#### Scenario: B7 two recommendations at once apply once

- **GIVEN** Paolo Tan's referred case
- **WHEN** he sends two recommendations at the same time
- **THEN** exactly one returns 200, the other 409, and the case has one recommendation and one new history entry

### Requirement: An override needs a reason code and a rationale

A counter-offer or a decline recommendation SHALL include one reason code of
`INCOME_NOT_SUFFICIENT`, `THIN_FILE_REDUCE_EXPOSURE`, `POLICY_EXCEPTION` or
`OTHER` and a rationale of 1 to 500 characters after trimming; otherwise 400
with field errors. Approve as requested SHALL include neither, nor any terms.
A refused recommendation changes nothing.

#### Scenario: V2 an override without a reason is refused

- **GIVEN** Paolo Tan's referred case for Joel Reyes
- **WHEN** he recommends a counter-offer of 12000000 centavos over 36 months with no reason code and no rationale, then a decline with reason code `OTHER` and a rationale of only spaces, then a decline with a 501-character rationale, then a decline with reason code `NOT_A_CODE`
- **THEN** the responses are 400 problem details with `errors` entries for `overrideReasonCode` and `rationale`, then `rationale`, then `rationale`, then `overrideReasonCode`, and the case is still `REFERRED` with no recommendation and no new history

#### Scenario: V2 the rationale limit counts the trimmed text

- **GIVEN** Paolo Tan's referred case for Joel Reyes
- **WHEN** he recommends decline with reason code `OTHER` and a rationale of 500 characters with spaces before and after it
- **THEN** the response is 200 with status `PENDING_APPROVAL`, and the stored rationale is the 500 characters without the spaces

#### Scenario: V2 the rationale limit counts characters as stored

- **GIVEN** Paolo Tan's referred case for Joel Reyes
- **WHEN** he recommends decline with reason code `OTHER` and a rationale of 500 characters that include the variation selector U+FE0F, and again with 501 such characters
- **THEN** the first is 200 with the rationale stored as sent, and the second is 400 with an `errors` entry for `rationale`, never 500

#### Scenario: V2 approve as requested refuses override fields

- **GIVEN** Paolo Tan's referred case
- **WHEN** he recommends approve as requested with a reason code, again with an amount, and again with `"amountCentavos": null`
- **THEN** each response is 400 problem details with an `errors` entry for the extra field (a field sent as null counts as sent), and the case is still `REFERRED`

#### Scenario: P4 the recommendation takes JSON with known fields only

- **GIVEN** Paolo Tan's referred case
- **WHEN** he sends a recommendation as a form-encoded body, then as JSON with an unknown field `approvedBy`, then with `kind` missing
- **THEN** the responses are 415, 400 naming `approvedBy`, and 400 naming `kind`, and the case is still `REFERRED`

### Requirement: Counter-offer terms stay within the request and the product

A counter-offer SHALL have an amount in whole pesos from ₱20,000 to the
requested amount and a tenor of 6 to 36 whole months, and SHALL change the
amount, the tenor or both (A-47). Otherwise the API SHALL answer 400 with a
field error and change nothing.

#### Scenario: V2 counter-offer terms outside the limits are refused

- **GIVEN** Paolo Tan's referred case for Joel Reyes, ₱200,000 for 36 months
- **WHEN** he recommends counter-offers, each with reason code `THIN_FILE_REDUCE_EXPOSURE` and a rationale, of 20000100 centavos over 36 months, 1999900 centavos over 36 months, 12000050 centavos over 36 months, 12000000 centavos over 5 months, 12000000 centavos over 37 months, 20000000 centavos over 36 months, and one with no amount
- **THEN** the responses are 400 with `errors` entries for `amountCentavos` (above the request), `amountCentavos` (below ₱20,000), `amountCentavos` (not whole pesos), `tenorMonths`, `tenorMonths`, `amountCentavos` (nothing changed) and `amountCentavos` (missing), and the case is still `REFERRED`

#### Scenario: V2 a counter-offer may change only the tenor

- **GIVEN** Paolo Tan's referred case for Joel Reyes, ₱200,000 for 36 months
- **WHEN** he recommends a counter-offer of 20000000 centavos over 24 months with reason code `POLICY_EXCEPTION` and a rationale
- **THEN** the response is 200 with status `PENDING_APPROVAL`

### Requirement: A case without an approvable grade can only be declined

On a referred case whose decision has no grade A–C (no score after a provider
outage, or grade D or E), the officer SHALL only be able to recommend decline;
approve as requested or a counter-offer SHALL get 409 and change nothing
(A-45). An outage referral SHALL first be decidable again (X3, A-79); the
referral part SHALL say whether the case can be decided again.

#### Scenario: V2 an outage referral without a score can only be recommended for decline

- **GIVEN** the bureau simulator was set to `outage` when Paolo Tan submitted Maria Santos, ₱150,000 for 24 months, so it was referred with `BUREAU_UNAVAILABLE` and no score
- **WHEN** Paolo recommends approve as requested, then a counter-offer of 10000000 centavos over 24 months with a reason and rationale, then decline with reason code `OTHER` and a rationale
- **THEN** the first two responses are 409 problem details and change nothing, and the decline returns 200 with status `PENDING_APPROVAL`

#### Scenario: V2 a grade E referral can only be recommended for decline

- **GIVEN** the KYC/AML simulator was set to `outage` when Paolo Tan submitted Bea Flores, ₱50,000 for 12 months, so it was referred with score 530, grade E
- **WHEN** Paolo recommends approve as requested
- **THEN** the response is 409 problem details and the case is still `REFERRED`, and its referral part shows the grade is not approvable

#### Scenario: X3 the referral part says when a case can be decided again

- **GIVEN** an outage referral for Maria Santos with no recommendation, the same case after Paolo Tan recommended decline, and Joel Reyes's normal referral
- **WHEN** each case is read
- **THEN** only the first case's referral part says it can be decided again

### Requirement: An approver approves within their authority and grades

An approver SHALL be able to approve a `PENDING_APPROVAL` case whose
recommendation is approve as requested or a counter-offer, when the
recommended amount is at most their authority and the decision's grade is in
their allowed grades. The approval SHALL store the approver and the approved
amount, tenor and grade, and move the case to `APPROVED` with one history
entry, in one transaction.

#### Scenario: V3 Rina approves Maria's ₱400,000 referral

- **GIVEN** Paolo Tan recommended approve as requested on Maria Santos, ₱400,000 for 24 months (grade B)
- **WHEN** Rina Aquino (authority ₱1,000,000, grades A–C) approves it
- **THEN** the response is 200 with status `APPROVED`, the approval shows Rina, 40000000 centavos, 24 months, grade B, and the newest history entry has actor Rina, role approver, action `REFERRAL_APPROVED`, from `PENDING_APPROVAL` to `APPROVED`

#### Scenario: V3 Jose approves a counter-offer within his authority

- **GIVEN** Paolo Tan recommended a counter-offer of ₱120,000 for 36 months on Joel Reyes (grade C)
- **WHEN** Jose Santos (authority ₱200,000, grades A–C) approves it
- **THEN** the response is 200 with status `APPROVED` and the approval shows 12000000 centavos over 36 months, grade C

#### Scenario: V3 an amount equal to the authority is within it

- **GIVEN** Paolo Tan recommended approve as requested on Joel Reyes, ₱200,000 for 36 months (grade C)
- **WHEN** Jose Santos (authority ₱200,000) approves it
- **THEN** the response is 200 with status `APPROVED`

#### Scenario: R2 a loan officer or loan operations cannot approve

- **GIVEN** a case awaiting approval
- **WHEN** Paolo Tan (loan officer, its recommender) calls the approve endpoint directly, and Marco Bautista (loan operations) does too, each also calling the approver's decline endpoint
- **THEN** every response is 403 problem details with the detail "Your role does not allow this action.", and the case is still `PENDING_APPROVAL` with no new history and no approval

### Requirement: Above the approver's authority the API blocks the approval

An approval whose recommended amount is above the approver's authority, or
whose grade is outside their allowed grades, SHALL get 403 problem details
with a detail naming the reason, SHALL change nothing, and the case SHALL stay
in the approvals queue for an approver with enough authority (V4).

#### Scenario: V4 Jose cannot approve Maria's ₱400,000 referral

- **GIVEN** Paolo Tan recommended approve as requested on Maria Santos, ₱400,000 for 24 months (grade B)
- **WHEN** Jose Santos (authority ₱200,000) approves it
- **THEN** the response is 403 problem details with the detail "This amount is above your approval authority. An approver with enough authority must approve it."; the case is still `PENDING_APPROVAL` with no approval and no new history; and the case is still in the approvals queue for Jose and for Rina
- **AND** Rina Aquino then approves it and the case is `APPROVED`

#### Scenario: V4 the authority check uses the recommended amount

- **GIVEN** Paolo Tan recommended a counter-offer of ₱150,000 for 24 months on Maria Santos's ₱400,000 referral
- **WHEN** Jose Santos approves it
- **THEN** the response is 200 with status `APPROVED`, because ₱150,000 is within his authority

#### Scenario: V4 a grade outside the approver's grades is blocked

- **GIVEN** an approver whose allowed grades do not include the case's grade (checked on the authority rule directly, since both seeded approvers allow A–C)
- **WHEN** the authority rule is asked whether that approver may approve
- **THEN** it answers no, with the reason "grade not allowed", and the API's detail is "This grade is outside the grades you may approve."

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

### Requirement: A decline recommendation or an ungraded case can only be declined

An approval SHALL get 409 problem details and change nothing when the
officer recommended decline (A-46) or the decision has no grade A–C (A-45).
Approve and decline on a case that has a recommendation but is no longer
awaiting approval SHALL get 409 "This case is no longer awaiting approval."
for every approver, whether or not they can still read it (A-57); a case with
no recommendation gets 404 "Case not found.".

#### Scenario: V3 a decline recommendation cannot be approved

- **GIVEN** Paolo Tan recommended decline on Joel Reyes with reason code `INCOME_NOT_SUFFICIENT`
- **WHEN** Rina Aquino approves it
- **THEN** the response is 409 problem details with the detail "The officer recommended decline, so this case can only be declined.", and the case is still `PENDING_APPROVAL`

#### Scenario: V3 an ungraded case cannot be approved

- **GIVEN** an outage referral without a score that carries an approve-as-requested recommendation by Paolo Tan (set up directly in the database, since the API refuses that recommendation, A-45)
- **WHEN** Rina Aquino approves it
- **THEN** the response is 409 problem details and the case is still `PENDING_APPROVAL`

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

### Requirement: Recommendations and approvers' decisions are append-only

Stored recommendations and approvers' decisions SHALL never be changed or
removed. The database SHALL refuse any update, delete or truncation of them.

#### Scenario: B6 review records cannot be changed or removed

- **GIVEN** a case with a recommendation and an approver's decision
- **WHEN** a database session tries to update the recommendation's amount and the decision's outcome, delete each, and truncate each table with `CASCADE`
- **THEN** each update and delete fails with an error saying that table is append-only, each truncation fails with an error saying a table is append-only, and both records are unchanged

### Requirement: The approved referral flows into the offer, signature and booking

An approved referral SHALL continue exactly as an auto-approved case: its
offer uses the approved terms, the simulated borrower accepts and signs, and
loan operations book and disburse it under maker-checker.

#### Scenario: B2 Joel's counter-offer from application to disbursement (flow F2)

- **GIVEN** all simulators answer normally
- **WHEN** Paolo Tan submits Joel Reyes, ₱200,000 for 36 months, income ₱45,000 (referred, 612, grade C, thin file); recommends a counter-offer of ₱120,000 for 36 months with reason code `THIN_FILE_REDUCE_EXPOSURE` and a rationale; Rina Aquino approves; Paolo records the simulated borrower's acceptance and signature; Marco Bautista prepares the booking; and Ella Reyes approves it
- **THEN** the case is `DISBURSED`; its offer, loan account and disbursement have principal 12000000 centavos at 160 basis points over 36 months; interest is 6912000 and total 18912000 centavos; schedule rows 1 to 35 total 525333 centavos each and row 36 totals 525345; and the history runs `APPLICATION_SUBMITTED`, `DECISION_REFERRED`, `RECOMMENDED_COUNTER_OFFER`, `REFERRAL_APPROVED`, `OFFER_ACCEPTED_AND_SIGNED`, `BOOKING_PREPARED`, `LOAN_BOOKED`, `LOAN_DISBURSED`
- **AND** the case's requested amount is still 20000000 centavos

### Requirement: Review actions take JSON only

The recommend, approve and decline actions SHALL accept only JSON bodies with
their declared fields: approve takes an empty body. Any other content type
gets 415 and any undeclared field gets 400; neither changes the case.

#### Scenario: P4 approver actions refuse non-JSON and extra fields

- **GIVEN** a case awaiting approval
- **WHEN** Rina Aquino approves with a form-encoded body, then with JSON `{"amountCentavos": 100}`, then declines with JSON containing `reason` and `decidedBy`
- **THEN** the responses are 415, 400 naming `amountCentavos`, and 400 naming `decidedBy`, and the case is still `PENDING_APPROVAL`

### Requirement: Refused review actions are logged without personal data

A 403 for authority or for the recommender SHALL write one warn line with the
request ID, method, route pattern, user ID and case ID, and no applicant name,
amount, rationale or reason text.

#### Scenario: R6 an authority refusal is traceable

- **GIVEN** Jose Santos is refused approving Maria Santos's ₱400,000 referral
- **WHEN** support looks up the request ID from the error body
- **THEN** the server log has one warn line with that request ID, the route pattern `/cases/:id/referral/approval`, Jose's user ID and the case ID, and none of the applicant's name, the amount or the rationale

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
