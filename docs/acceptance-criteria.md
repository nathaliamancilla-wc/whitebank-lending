# Acceptance criteria

The PRD has success metrics but no per-requirement acceptance criteria, so these
are ours, derived from the challenge's required capabilities. Each ID is reused
in spec scenario titles, test names and the design notes, so every requirement
traces to a scenario and a test.

Numbers (limits, ages, score cut-offs, authority) come from `docs/domain.md`;
if they disagree, domain.md wins and this file is fixed.

## Roles and segregation of duties (R)

- **R1** Each seeded role (loan officer, approver, loan operations) signs in and lands on its own queue.
- **R2** A loan officer calling the approve API directly gets 403, and nothing changes.
- **R3** An approver calling the book API gets 403.
- **R4** A user can't view or act on a case outside their role.
- **R5** The user who prepared a booking (or an override) can't approve it, even with the right role.
- **R6** Every API route requires sign-in unless explicitly public, refuses any role it doesn't name (deny by default), takes identity only from the session, logs refusals without personal data, and keeps one user's request volume from blocking another user.

## Application (A)

- **A1** A valid personal-loan application (₱20,000–₱500,000, 6–36 months) saves as Submitted.
- **A2** An amount or tenor outside the limits, or a missing field, is rejected by the API with a field-level error, and nothing is saved.
- **A3** After a refresh, the data and status are unchanged.

## Decision (D)

- **D1** A sanctions hit means auto-decline with a reason code, and the case isn't scored.
- **D2** Age outside 21–65 means a knockout.
- **D3** Score 700 or above, no referral triggers, amount ₱300,000 or less: auto-approve (Maria Santos, 746).
- **D4** Score 600–699 or a thin bureau file: refer (Joel Reyes, 612).
- **D5** Score below 600: auto-decline.
- **D6** Good score but amount above the auto-approval limit: refer.
- **D7** Every decline or referral has at least one readable reason code.
- **D8** The decision record stores the inputs snapshot, rule-set version, scorecard version and outcome. Re-running the engine on the stored inputs gives the identical result.
- **D9** DTI above 60% is a knockout; DTI above 40% (and not above 60%) refers.

## Referral and approval (V)

- **V1** A referred case shows applicant data, rule results, score, reason codes and the referral trigger.
- **V2** A recommendation that differs from the automated outcome needs a reason, or the API rejects it.
- **V3** An approver can approve within their authority and grades (Rina Aquino ₱1,000,000, Jose Santos ₱200,000; grades A–C).
- **V4** Above the approver's authority (Jose Santos on Maria Santos's ₱400,000 referral), the API blocks the approval, the state is unchanged, and the case stays in the queue for an approver with enough authority.

## Booking (B)

- **B1** Only approved and signed cases can be booked; a pre-booking checklist confirms this.
- **B2** Maker submits, a different checker approves, and the result is one loan account, one schedule and one disbursement.
- **B3** The schedule total equals principal plus interest, to the centavo.
- **B4** A repeated or double-clicked booking returns the same account and creates no duplicate disbursement.
- **B5** Case status, decision record, loan account, schedule and disbursement all agree.
- **B6** Every state change appears in the history: who did what, and when.
- **B7** Status changes only along the transitions in `docs/domain.md` §9; any other change is refused with 409 and changes nothing.

## Failure (X)

- **X1** Bureau outage or timeout: the case is referred with "bureau unavailable", not declined.
- **X2** Core timeout: the case goes to the exception queue. A retry with the same key creates exactly one account.

## User experience (U)

- **U1** Consequential actions show a confirm dialog.
- **U2** Errors are understandable.
- **U3** Simulated data is labelled as simulated.

## Platform (P)

Already built in step 0.1; seeded as specs in `openspec/specs/`.

- **P1** The API reports its health without authentication, and the console shows anyone whether the API is reachable.
- **P2** Every response carries a request ID; a safe caller-supplied ID is reused, an unsafe one is replaced.
- **P3** Every error is RFC 9457 problem details with the request ID; unexpected errors reveal no internals.
- **P4** Invalid requests (bodies and route parameters such as case IDs) are rejected with field-level errors; undeclared fields are rejected; a body in another content type, unreadable, nested too deeply or containing null characters gets a fixed 4xx answer, never a 500.
