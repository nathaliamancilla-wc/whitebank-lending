# WhiteBank Lending MVP: Product and Technical Design Notes

Nathalia Mancilla · AI'm Ready Product Engineer Challenge · 30 November 2026

Live: https://whitebank-lending.vercel.app (demo accounts on the sign-in page)
Code: github.com/nathaliamancilla-wc/whitebank-lending. Evidence:
`docs/VERIFICATION.md` (requirements traced to code, tests and live output).

---

## 1. Problem, users and scope

**Problem.** WhiteBank wants to modernize personal-loan origination before it
commits to the full platform. The first release has to prove that lending
decisions and bookings can be trusted:
- decisions are consistent and explainable;
- nobody acts outside their authority;
- no centavo is out of place;
- no loan is booked twice.

**Users** (seeded staff accounts):

| Role | Seeded users | Job in this slice |
|---|---|---|
| Loan officer | Paolo Tan, Andrea Lim | Captures applications, reviews referrals, recommends, records the (simulated) borrower's answer |
| Approver | Rina Aquino (₱1,000,000), Jose Santos (₱200,000) | Approves within authority and grades A–C; declines with a reason |
| Loan operations | Marco Bautista, Ella Reyes | Prepares a booking (maker); a different user approves it (checker); retries failures |
| Testing account | Test Admin | Switches simulator faults; reads every case; acts on none |

**Scope chosen.** One personal-loan product (PL v1: ₱20,000–₱500,000, 6–36
months), staff web console only:
- application → automated decision → referral review and approval → offer and
  simulated e-signature → maker-checker booking in a simulated core →
  disbursement;
- flows **F1** (Maria Santos, auto-approved) and **F2** (Joel Reyes, thin
  file, referred, counter-offer), plus outage and retry cases;
- five simulated providers: bureau, KYC/AML, core, e-signature, disbursement.

**Success criteria** (each is an acceptance-criteria ID used in specs and test
names, `docs/acceptance-criteria.md`):
- every permission and limit is refused by the API, not only hidden in the
  UI (R2–R6, V4);
- a decision replays to the identical result from its stored inputs (D8);
- every schedule reconciles to principal plus interest to the centavo (B3);
- a repeated or concurrent booking creates exactly one account and one
  disbursement (B4, X2);
- a provider outage never declines (X1, X3).

The audit on 29 November found all 18 required capabilities DONE, with live
output (`docs/VERIFICATION.md`). Tests: 566 automated, 0 skipped (API 118
unit and 262 end-to-end on real PostgreSQL; console 186).

**Key assumptions** (79 recorded, each with who decided, in
`docs/assumptions.md`):
- interest is add-on (flat), with the remainder in the last instalment;
- two approvers with different authority, so the authority block can be shown;
- debt-to-income above 40% refers and above 60% is a knockout;
- declared income is trusted (no income verification);
- auto-decided cases cannot be overridden;
- an above-authority approval is blocked, not escalated.

**Explicit deferrals against the PRD** (reasons in `docs/domain.md` §11):

| PRD item | Why deferred |
|---|---|
| F3 branch-assisted capture with OCR income verification | Needs OCR, a branch role and consent capture; not a required capability. Declared income is trusted (A-07) |
| F4 email/file intake into drafts | Intake channel, not part of the application-to-booking slice |
| F5 home loan, collateral, credit committee | Out of scope by the brief |
| F6 compliance escalation, borrower-safe wording | No compliance role or borrower surface. Sanctions hits still auto-decline with reason codes (D1) |
| F7 collections, restructuring | Post-booking; out of scope |
| F8 rule configuration, shadow mode, kill switch | Rules are versioned code (ADR-004). No AI model in the decision path |
| Diminishing-balance interest, EIR disclosure, fees | Add-on interest is exact and explainable. Disclosure is needed before a real launch |
| SSO/MFA, user administration | Seeded demo accounts. Production would use SSO |

## 2. A referred loan across roles (F2), with acceptance criteria

Joel Reyes applies for ₱200,000 over 36 months, income ₱45,000.

| # | Who | What happens | Testable criteria |
|---|---|---|---|
| 1 | Loan officer Paolo | Submits the application. The API validates it against PL v1 limits (out-of-limit or missing fields → 400 with field errors, nothing saved) | A1, A2 |
| 2 | System | Knockouts pass (age 27, no sanctions, no default, DTI 27.2% ≤ 60%). Scorecard v1: 560 + 22 + 5 + 25 = **612, grade C**. Referred with `SCORE_GREY_ZONE`, `THIN_FILE`. Decision record stored with inputs and `ruleset-v1` / `scorecard-v1` | D4, D7, D8 |
| 3 | Paolo | Reviews applicant data, rule results, score, reasons and provider data. Recommends a **counter-offer of ₱120,000 / 36** with reason code `THIN_FILE_REDUCE_EXPOSURE` and a rationale (without them → 400) | V1, V2 |
| 4 | Approver Jose (₱200,000) or Rina | Approves within authority and grade. Paolo calling the approve API gets 403. On Maria's ₱400,000 referral, Jose gets 403 and the case stays in the queue for Rina | R2, V3, V4, R5 |
| 5 | Paolo | Records the simulated borrower's acceptance and e-signature. Offer: 1.6%/month add-on, interest ₱69,120.00 | B1, U3 |
| 6 | Ops Marco, then Ella | Marco ticks the checklist and prepares; Marco approving his own → 403; Ella approves → core books the account, disbursement pays ₱120,000 | B1, B2, R5 |
| 7 | System | Schedule: rows 1–35 ₱5,253.33, row 36 ₱5,253.45, total ₱189,120.00 = principal + interest. Status, decision, offer, account, schedule and disbursement agree; 8 history entries (who, what, when, from → to) | B3, B5, B6 |

A repeat or double-click at step 6 returns the same account (B4). A core
timeout at step 6 moves the case to Booking failed, in the exceptions queue,
and a retry books exactly once (X2).

## 3. System view

```mermaid
flowchart TB
  subgraph Browser
    UI["Staff console<br/>Next.js 16 / React 19<br/>(Vercel)"]
  end
  subgraph API["Lending API: NestJS 11 (Railway, one instance)"]
    G["Global guards<br/>session · roles (deny by default)<br/>JSON-only · throttling"]
    M["Modules: cases · referrals · offers<br/>booking · queues · auth"]
    D["Decision engine<br/>pure function, ruleset-v1 + scorecard-v1"]
    MON["money.ts<br/>(all rounding)"]
    P["Ports (@whitebank/contracts)"]
  end
  SIM["Simulated providers (in-process, each with outage / timeout / malformed switches)<br/>Credit bureau · KYC/AML · Core banking · E-signature · Disbursement"]
  DB[("PostgreSQL 16<br/>append-only history,<br/>decision records, booking records")]
  UI -- "/api/* proxy, session cookie" --> G --> M
  M --> D
  M --> MON
  M --> P --> SIM
  M --> DB
```

- **UI.** Hides actions a role cannot take, but is never the control. Every
  rule is re-checked by the API (non-negotiable 1).
- **Backend.** One NestJS module per feature. Cross-cutting errors (RFC 9457
  problem details with a request ID), auth and money live in `common/`.
- **Decision logic.** A pure, versioned function. No clock, no I/O, no AI.
- **Simulation boundary.** Workflow and decision code import only port
  interfaces. A test fails if they import a simulator class. Each simulator
  has outage, timeout and malformed-reply switches, which only the testing
  account can flip.
- **Data store.** PostgreSQL holds all amounts as BIGINT centavos. History,
  decision records and booking records refuse UPDATE, DELETE and TRUNCATE
  (database triggers).

## 4. Application lifecycle and data

```mermaid
stateDiagram-v2
  [*] --> SUBMITTED: officer submits (A1)
  SUBMITTED --> APPROVED: auto-approve
  SUBMITTED --> REFERRED: refer
  SUBMITTED --> AUTO_DECLINED: knockout or score < 600
  REFERRED --> PENDING_APPROVAL: officer recommends
  REFERRED --> APPROVED: decide again after outage (X3)
  REFERRED --> AUTO_DECLINED: decide again after outage (X3)
  PENDING_APPROVAL --> APPROVED: approver, within authority
  PENDING_APPROVAL --> DECLINED: approver, reason code + reason
  APPROVED --> SIGNED: borrower accepts + e-signs (simulated)
  APPROVED --> OFFER_DECLINED
  SIGNED --> PENDING_BOOKING_CHECK: maker prepares
  PENDING_BOOKING_CHECK --> SIGNED: checker rejects
  PENDING_BOOKING_CHECK --> BOOKED: checker approves, core books
  PENDING_BOOKING_CHECK --> BOOKING_FAILED: core timeout/outage
  BOOKING_FAILED --> BOOKED: retry, same key
  BOOKED --> DISBURSED
  BOOKED --> DISBURSEMENT_FAILED
  DISBURSEMENT_FAILED --> DISBURSED: retry, same key
```

- **One way to change status.** Status changes only through the case state
  machine. Any other move → 409 and nothing changes (B7). Each move and its
  history entry, plus any record it creates, are written in one transaction.
- **Decision record.** Created at SUBMITTED → decision. It holds:
  - an inputs snapshot (application, every provider reply or failure, the
    as-of date);
  - rule-set and scorecard versions;
  - each rule's result, DTI as an exact fraction, score, grade, outcome and
    reason codes.

  Append-only: deciding again after an outage adds a record and keeps the
  first. The case page shows a live **replay check**.
- **Loan account, schedule, disbursement.** Created only at
  PENDING_BOOKING_CHECK → BOOKED / DISBURSED. Each is unique per case and per
  idempotency key (`book-<caseId>`, `disburse-<caseId>`). The schedule is the
  core's reply, stored as a read-only snapshot.

## 5. Security boundaries: where each check is enforced

| Control | UI | API guard | Service layer (in the transaction) | Database |
|---|---|---|---|---|
| Sign-in, session | Sign-in page; expired session → sign-in | Session guard on every route unless `@Public()`; identity only from the signed cookie, never the body | — | Passwords bcrypt-hashed |
| Role permissions | Menu and buttons per role | `@Roles()` on every route; a route without roles refuses everyone (deny by default). 56 wrong-role calls → 56 × 403 in the audit | Officer actions re-check the case creator (other officers get 404) | — |
| Case visibility | Lists show only visible cases | — | Officer: own cases; approver: awaiting approval or decided by them; ops: from Approved on | — |
| Authority limit | Flags the case and hides Approve | — | Amount ≤ approver authority and grade A–C, read from the DB at approval time; else 403 | Approval tied to its recommendation's terms (trigger) |
| Maker-checker (override) | — | Recommend = officer role; approve = approver role | The recommender's user ID can never approve | Check constraint refuses a decision by the recommender |
| Maker-checker (booking) | No Approve button for the maker | Ops role only | Stored `prepared_by` ≠ session user, else 403 | Constraint refuses a checker who is the maker |
| Simulator faults | Menu item only for the testing account | `TEST_ADMIN` only | — | — |

## 6. Three technical decisions

**Decision 1: money as integer centavos, add-on interest, remainder in the
last row (ADR-001).**
- *Alternatives:* decimal.js with `NUMERIC(14,2)`; diminishing-balance
  interest; rounding every row.
- *Rationale:* add-on interest needs one multiply and one division. Integers
  are exact, and BIGINT avoids `NUMERIC`-as-string conversions. Interest is
  rounded half-up once per loan. Rows take floor(principal ÷ n) and
  floor(interest ÷ n), and the last row absorbs both remainders, so totals
  always reconcile (B3). All rounding lives in `money.ts`.
- *Trade-off and risk:* flat rates look cheaper than they are. A real launch
  needs the effective-interest-rate disclosure.
- *Reconsider if:* daily accrual, fractional fees or multi-currency
  (→ decimal.js), or a move to amortizing interest.

**Decision 2: server-derived idempotency keys + unique constraints + row lock
(ADR-003).**
- *Alternatives:* a client `Idempotency-Key` header; a lock alone; a unique
  constraint alone.
- *Rationale:* there is exactly one booking per application, so the key is
  derived from the case (`book-<caseId>`). Every retry, from any tab or user,
  sends the same key. The core returns the original result for a key it has
  seen, the case row lock serializes concurrent approvals, and the unique
  constraints stop a second row even if there is a bug. The audit fired two
  approvals in parallel and got the same account and 1 row each.
- *Trade-off and risk:* one database and no distributed lock. The simulators
  keep their key memory in process memory, so a retry after an API restart
  could double-book in the simulated core. Lending's own constraints still
  refuse a second account.
- *Reconsider if:* tranche disbursements (a key per tranche), or more than one
  API instance (persist simulator keys).

**Decision 3: deterministic versioned scorecard, append-only decision records,
no AI in the decision path (ADR-004).**
- *Alternatives:* LLM or ML scoring; rules editable in the database; storing
  only the outcome.
- *Rationale:*
  - Knockouts run before any score and short-circuit it.
  - The engine is a pure function of a stored inputs snapshot and a version
    pair, so any decision can be explained line by line.
  - Any decision can be replayed: the audit replayed 12/12 stored decisions
    identically, and every case page shows the replay check.
  - A provider failure is an input that refers and never declines (X1). Once
    the provider is back, the officer can decide again (X3).
- *Trade-off and risk:* changing a rule is a code change and a deploy, not
  configuration (PRD F8).
- *Reconsider if:* credit risk must change rules without a release. That
  needs versioned rule configuration under maker-checker, with a test
  harness.

## 7. Limitations and next steps

**Known limitations:**
- One API instance. Simulator faults and key memory live in process memory
  and reset on restart or redeploy.
- A provider call is made while the case row is locked, bounded at 3 seconds.
- Add-on interest only; no fees or disclosure.
- Declared income is trusted.
- Auto-decided cases cannot be overridden; above-authority approvals are
  blocked, not escalated.
- One shared demo password, no MFA.
- Reason labels are written for staff, not borrowers.
- No end-to-end browser test suite. UI behaviour is covered by 186 component
  tests and manual walks recorded per change.

**What remains uncertain or must be validated:**
- the scorecard cut-offs and weights against real portfolio data;
- authority limits and grades with Credit Risk;
- whether the bank wants escalation rather than a block above authority;
- reconciliation with a real core's quote and schedule API.

**Next most valuable improvements:**
1. Persist simulator idempotency keys, so retries are safe across restarts.
2. Diminishing-balance interest with EIR disclosure.
3. SSO and MFA.
4. Escalation of above-authority approvals.
5. Income verification (F3), then compliance escalation (F6).
6. Rule configuration under maker-checker (F8).
