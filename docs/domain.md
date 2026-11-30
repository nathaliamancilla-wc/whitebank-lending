# Domain rules (MVP)

The parts of the WhiteBank Lending PRD this MVP uses, plus the values we chose
where the PRD and the challenge brief are silent. Agents read this instead of
the PRD. Where a value is our assumption, it is listed in `docs/assumptions.md`.

Money is shown here in pesos for readability; the system stores integer
centavos (ADR-001). Rates are stored in basis points (1.2% = 120 bp).

## 1. Scope

In: one personal loan product, staff console only, from application capture to
booking and disbursement in a simulated core. Flows F1 (auto-approved, Maria
Santos) and F2 (referred thin file with counter-offer, Joel Reyes), plus the
failure cases in section 10. Borrower actions (accept offer, e-sign) are
simulated by a staff-side button labelled "Simulated borrower action".

Out (deferred): see section 11.

## 2. Roles and seeded users

Usernames are `first.last` in lower case (e.g. `paolo.tan`, `rina.aquino`).

| User | Role | Authority / notes |
|---|---|---|
| Paolo Tan | `LOAN_OFFICER` | Captures applications, reviews referred cases, recommends |
| Andrea Lim | `LOAN_OFFICER` | Second officer, for "outside your cases" tests |
| Rina Aquino | `APPROVER` | Up to ₱1,000,000, grades A–C |
| Jose Santos | `APPROVER` | Up to ₱200,000, grades A–C (junior; shows the authority block) |
| Marco Bautista | `LOAN_OPERATIONS` | Prepares bookings (maker) and can check others' bookings |
| Ella Reyes | `LOAN_OPERATIONS` | Checks bookings (checker) and can prepare her own |
| Test Admin (`test.admin`) | `TEST_ADMIN` | Not staff: the testing account. Switches simulator faults; reads every case; takes no case action (A-65, A-66) |

Who can do what (enforced in the API, ADR-002):

| Action | Officer | Approver | Operations | Test admin |
|---|---|---|---|---|
| Create / view own applications | yes | - | - | - |
| View referred-case queue, recommend | yes | - | - | - |
| View approval queue, approve / decline | - | approve within authority; decline any (A-51) | - | - |
| Record simulated borrower acceptance and signature | yes | - | - | - |
| Prepare booking (maker) | - | - | yes | - |
| Approve booking (checker) | - | - | yes, never their own | - |
| Retry a failed booking | - | - | yes | - |
| View case detail, decision record, history | yes | yes | yes | yes, every case |
| Toggle simulator faults (Simulator controls) | - | - | - | yes, only role (A-65) |

An approver can view every case awaiting approval and the cases they approved
or declined (A-48, A-49); an officer can view the cases they created (in this
MVP only the creator recommends, so "or recommended" adds no case, A-53);
operations can view every case from Approved onward; the testing account can
view every case and its list ("All cases") but no action route admits it
(A-66, A-68).

## 3. Product

| Field | Value |
|---|---|
| Code / name | `PL` Personal loan, core product `CORE-PL-01`, product config `v1` |
| Amount | ₱20,000 – ₱500,000, whole pesos |
| Tenor | 6 – 36 months, whole months |
| Auto-approval limit | ₱300,000 |
| Pricing | Add-on interest per month by grade: A 1.2%, B 1.4%, C 1.6% |
| Fees | None in this MVP |

## 4. Seeded applicants (synthetic)

| Applicant | Age | Monthly income | Monthly obligations (bureau) | Years as customer | Bureau file | Stable inflow | Recent missed payment | Other | Expected outcome |
|---|---|---|---|---|---|---|---|---|---|
| Maria Santos | 34 | ₱85,000 | ₱5,000 | 6 | Full | yes | no | - | ₱150,000 / 24 mo: score 746 (A), auto-approve |
| Joel Reyes | 27 | ₱45,000 | ₱3,500 | 2 | Thin | no | no | - | ₱200,000 / 36 mo: score 612 (C), refer (thin file) |
| Ramon Cruz | 41 | ₱60,000 | ₱4,000 | 3 | Full | yes | no | Sanctions match | ₱50,000 / 12 mo: auto-decline, not scored |
| Lito Garcia | 67 | ₱40,000 | ₱2,000 | 10 | Full | yes | no | - | ₱80,000 / 24 mo: knockout, age |
| Bea Flores | 30 | ₱30,000 | ₱9,000 | 0 | Full | no | yes | - | ₱50,000 / 12 mo: DTI 46.6%, score 530 (E), auto-decline |
| Nico Ramos | 38 | ₱35,000 | ₱18,000 | 4 | Full | yes | no | - | ₱100,000 / 24 mo: DTI 67.9%, knockout |
| Kyla Mendoza | 19 | ₱25,000 | ₱1,000 | 1 | Full | yes | no | - | ₱30,000 / 12 mo: knockout, age (not scored) |
| Paul Villanueva | 20 | ₱30,000 | ₱1,500 | 2 | Full | yes | no | Turns 21 on 3 May 2027 | ₱50,000 / 12 mo: knockout, age (not scored) |
| Ana Dizon | 21 | ₱40,000 | ₱2,000 | 3 | Full | yes | no | - | ₱60,000 / 12 mo: DTI 19.9%, score 713 (B), auto-approve |

Maria applying for ₱400,000 / 24 mo instead scores 726 (B, DTI 33.0%) and is
referred only because the amount is above the auto-approval limit (D6).

## 5. Automated decision (rule set v1, scorecard v1)

### 5.1 Inputs

Application (amount, tenor, declared monthly income, birth date), credit
bureau (file depth, monthly obligations, existing default, recent missed
payment), KYC/AML (sanctions match), core relationship data (years as customer,
stable salary inflow). All inputs are snapshotted into the decision record.

**Debt-to-income (DTI)** = (bureau monthly obligations + proposed monthly
installment) ÷ declared monthly income, where the proposed installment uses
the grade C rate (the highest approvable rate) so DTI does not depend on the
score. Compared as exact fractions, not rounded percentages.

### 5.2 Knockouts (always first; a score never overrides them)

| Rule | Fails when | Reason code |
|---|---|---|
| Age | Age at application date < 21 or > 65 | `AGE_OUT_OF_RANGE` |
| Sanctions | AML returns a sanctions or watchlist match | `SANCTIONS_MATCH` |
| Existing default | Bureau reports a current default | `EXISTING_DEFAULT` |
| DTI cap | DTI > 60% | `DTI_ABOVE_CAP` |

A knocked-out case is not scored (score is null).

### 5.3 Scorecard v1 (deterministic, no AI)

Start at 560, then:

| Factor | Points |
|---|---|
| Years as customer | +11 per year, up to 8 years |
| Bureau file | Full +45, thin +5, none −10 |
| DTI | < 25% +45, < 35% +25, < 45% 0, otherwise −35 |
| Stable salary inflow | +30 |
| Recent missed payment | −40 |

Clamp to 450–820. Grade: A ≥ 740, B ≥ 700, C ≥ 600, D ≥ 560, otherwise E.

Worked examples: Maria 560 + 66 + 45 + 45 (DTI 16.1%) + 30 = **746 (A)**.
Joel 560 + 22 + 5 + 25 (DTI 27.2%) = **612 (C)**.

The PRD's F1 narrative quotes 742 for Maria; that number is illustrative. Our
scorecard gives 746 for our seeded Maria, and the code is the source of truth.

### 5.4 Referral triggers

| Trigger | Reason code |
|---|---|
| Score 600–699 (grey zone) | `SCORE_GREY_ZONE` |
| Thin bureau file | `THIN_FILE` |
| No bureau file | `NO_BUREAU_FILE` |
| DTI above 40% (and not above 60%) | `DTI_ABOVE_40` |
| Amount above ₱300,000 auto-approval limit | `AMOUNT_ABOVE_AUTO_LIMIT` |
| Bureau, AML or core unavailable (outage, timeout, bad reply) | `BUREAU_UNAVAILABLE` / `AML_UNAVAILABLE` / `CORE_UNAVAILABLE` (A-25) |

### 5.5 Outcome, in order of precedence

1. Any knockout fails → **auto-decline** with the knockout reason codes.
2. Any provider (bureau, KYC/AML or core) is unavailable → **refer** (never
   decline, A-33), with each unavailable provider's code followed by every
   referral trigger that can still be checked. A sanctions match still declines
   if AML answered, because knockouts come first. Once the provider is back,
   the creating officer can decide the case again before any recommendation
   (AC X3, A-79): a new decision record is appended and follows this same
   precedence.
3. Score < 600 → **auto-decline** with `SCORE_BELOW_THRESHOLD` plus the
   scorecard's negative factors present: `HIGH_DTI` (DTI 45% or more),
   `RECENT_MISSED_PAYMENT`, `NO_BUREAU_FILE` (A-32).
4. Score 600–699, or any referral trigger → **refer** with every trigger's code.
5. Otherwise (score ≥ 700, no trigger, amount ≤ ₱300,000) → **auto-approve**.

Every decline and referral carries at least one reason code, and each code has a
plain-language label for staff (e.g. `THIN_FILE` → "Thin bureau file: too
little credit history to score confidently").

## 6. Referral review and approval

- The engine's recommendation for a referred case is **approve the requested
  amount and tenor**; scorecard v1 does not size loans.
- The loan officer recommends one of: approve as requested, counter-offer
  (lower amount and/or different tenor within product limits), or decline.
- A recommendation other than "approve as requested" is an **override**: it
  needs a reason code (`INCOME_NOT_SUFFICIENT`, `THIN_FILE_REDUCE_EXPOSURE`,
  `POLICY_EXCEPTION`, `OTHER`) and free-text rationale, or the API rejects it.
- The approver approves or declines the recommendation. Approval is allowed only
  when the recommended amount ≤ the approver's authority and the grade is in
  their allowed grades. Otherwise the API blocks it, the case stays in the
  approval queue, and an approver with enough authority must act.
- The officer who recommended cannot also approve (different roles, and checked
  by user ID).
- Auto-approved and auto-declined cases cannot be overridden in this MVP.

Decided for this MVP (docs/assumptions.md):

- A counter-offer is in whole pesos, from ₱20,000 to the requested amount, with
  a tenor of 6–36 months, and changes at least one term (A-47).
- A referred case without grade A–C (no score after an outage, or grade D/E)
  can only be recommended for decline and can only be declined (A-45). An
  outage referral can first be decided again by its creating officer (A-79).
- A decline recommendation can only be confirmed by the approver (A-46).
- Every approver sees every case awaiting approval; one they cannot approve is
  flagged and has no Approve button, and the API refuses it (A-48).
- Any approver may decline, whatever the amount (A-51), always with a reason
  (A-52) and a decline reason code (A-72): `CAPACITY_TO_REPAY` (income does
  not support the repayments), `CREDIT_HISTORY` (credit history does not meet
  policy), `INSUFFICIENT_INFORMATION` (not enough verified information to
  approve), `OUTSIDE_POLICY` (outside lending policy) or `OTHER` (see reason).
  This applies even when confirming the officer's decline recommendation.
- Only the officer counter-offers; the approver approves or declines. An
  approval above authority is blocked, not escalated: an approver with enough
  authority acts from the shared approvals queue (A-48, A-73).
- An approved referral's offer uses the approved amount and tenor at the
  decision grade's rate; the case keeps the requested terms (A-56).

## 7. Offer and signature (simulated borrower)

An approved case becomes an offer at the approved amount, tenor and grade rate.
The offer also shows an estimated monthly installment (and the last one, when
it differs), from the same split the core uses (ADR-001 R8); the core's
schedule at booking is the one of record. A loan officer records the
borrower's acceptance and e-signature through the
simulated e-signature service. A declined offer closes the case.

## 8. Booking and disbursement

- **Pre-booking checklist:** decision or approval complete, offer accepted,
  documents signed. All must pass before booking can be prepared.
- **Maker-checker:** a loan operations user prepares the booking; a *different*
  loan operations user approves it. Approval calls the simulated core to create
  the loan account and schedule, then the simulated disbursement service.
- **Interest (add-on):** interest = principal × monthly rate × tenor, rounded
  half-up to the centavo once (ADR-001).
- **Schedule:** the simulated core computes it (PRD P2: the core owns schedules).
  Each row's principal = floor(principal ÷ tenor) and interest =
  floor(interest ÷ tenor); the last row absorbs both remainders. Totals equal
  principal + interest exactly.
  Joel's counter-offer, ₱120,000 / 36 mo at 1.6%: interest ₱69,120.00; rows 1–35
  pay ₱5,253.33, row 36 pays ₱5,253.45; total ₱189,120.00.
- **Due dates:** monthly on the booking day of month, clamped to month end:
  installment n falls due n months after the booking date (Philippine time,
  A-43). No business-day adjustment in this MVP.
- **Disbursement:** the principal (no fees, A-11), right after the core books
  the loan, in the same approval (A-39).
- **Duplicates:** one loan account and one disbursement per application, ever
  (ADR-003).

## 9. Case states

```
SUBMITTED ──decision──▶ AUTO_DECLINED                       (end)
          ├────────────▶ REFERRED ──recommend──▶ PENDING_APPROVAL ──approve──▶ APPROVED
          │                                                   └──decline──▶ DECLINED (end)
          │   REFERRED ──decide again (outage referral only, X3)──▶ APPROVED / AUTO_DECLINED / REFERRED
          └────────────▶ APPROVED (auto)
APPROVED ──borrower accepts and signs──▶ SIGNED
         └──borrower declines offer──▶ OFFER_DECLINED (end)
SIGNED ──prepare booking (maker)──▶ PENDING_BOOKING_CHECK
PENDING_BOOKING_CHECK ──checker rejects──▶ SIGNED
                      ──checker approves──▶ BOOKED ──disbursed──▶ DISBURSED (end)
                      ──core fails or times out──▶ BOOKING_FAILED ──retry──▶ BOOKED
BOOKED ──disbursement fails──▶ DISBURSEMENT_FAILED ──retry──▶ DISBURSED
```

The three "decide again" moves are allowed only with their own history
actions (`DECISION_RERUN_AUTO_APPROVED`, `DECISION_RERUN_AUTO_DECLINED`,
`DECISION_RERUN_REFERRED`), only on a referral whose latest decision has a
provider-unavailable code and no recommendation yet (A-79).
Any other transition is rejected with 409 and changes nothing. Every transition
writes an activity-history entry (actor, action, from, to, time, request ID) in
the same transaction.

## 10. Failure behavior

| Failure | Behavior | AC |
|---|---|---|
| Bureau outage / timeout / bad reply | Refer with `BUREAU_UNAVAILABLE`; never decline | X1 |
| AML outage / timeout | Refer with `AML_UNAVAILABLE` | X1 |
| Core outage / timeout (relationship data) | Refer with `CORE_UNAVAILABLE` (A-25) | X1 |
| Core timeout or outage on booking | `BOOKING_FAILED`, shown in the exception queue; retry reuses the same idempotency key and yields exactly one account | X2 |
| Disbursement failure | `DISBURSEMENT_FAILED`; retry reuses its key; one disbursement | X2 |
| E-signature outage / timeout / bad reply | The case stays Approved; the officer is told to try again; a retry reuses `esign-<caseId>` | U2 |
| Double-click / repeated request | Same response returned; no duplicate record | B4 |

Faults are switched on per simulator from a panel labelled "Simulator
controls" (ADR-005), by the testing account `test.admin` only (A-65).

## 11. Deferred (with reason)

Product configurator and versioned rule editing (rules are versioned code),
borrower app, branch and email intake, OCR and income verification (declared
income is trusted), documents and templates, collateral and home loans, credit
committee, collections, analytics, notifications beyond the top bar's live list of waiting work (no push, e-mail or read state; A-84), SSO and MFA, staff user
administration and self-registration (staff accounts are seeded; in production
IT provisions them, with SSO), multi-tenancy,
kill switch and shadow mode, Truth in Lending disclosure statement and
effective interest rate, fees, business-day calendars, SLA timers, request for
more information, overrides of auto-decided cases.

Also deferred, found by the 2026-11-29 re-review against the PRD and the
prototype (change align-with-brief):

- Decision: the fraud check (F1 step 2) and the fraud or identity flag,
  related-party or insider, and policy-exception referral triggers; the
  blacklist knockout. The MVP's knockouts and triggers are §5.2 and §5.4.
- Borrower consent capture and a consent record before the bureau pull. The
  bureau is simulated and the data synthetic.
- Borrower-safe decline wording. Reason labels are written for staff; there
  is no borrower surface (A-75).
- An approver's counter-offer, and escalation of an above-authority approval
  (A-73).
- A reconciliation report between lending and the core (the bookings queue's
  Exceptions list is built).
- A tenant ID on every record (multi-tenancy is deferred above).
- Prototype actions and screens: withdraw an application, the approver's
  "return to analyst", team queue (unassigned, pick, reassign), credit memo, a
  disbursements list page (a disbursement shows on its case's Loan account
  section), global search.
- The compliance/audit, credit-risk manager and branch-officer roles and their
  screens. Per-case history is the audit trail in this MVP; the testing
  account reads it across every case on the read-only "Audit log" page (A-85).
  Sign-ins and simulator switches are not recorded. The three seeded roles are
  the ones the challenge requires.

None of these are in the challenge's required capabilities; they are listed
because the PRD includes them, so the design notes can show explicit deferrals.
The one that touches F2: the PRD has the officer request bank statements and
confirm income (F2 step 5). Our F2 skips that (assumption A-07).
