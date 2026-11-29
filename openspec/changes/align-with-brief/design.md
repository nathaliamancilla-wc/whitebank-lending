# Design: align-with-brief

## D1. Provider data comes from the stored inputs snapshot

`toDecisionView` adds `providerData`, built only from `DecisionRecord.inputs`.
The providers are not called again, so the record stays as it was (ADR-004
R1):

```ts
providerData: {
  bureau: { fileDepth: 'FULL' | 'THIN' | 'NONE'; monthlyObligationsCentavos: number; existingDefault: boolean; recentMissedPayment: boolean } | null;
  kycAml: { sanctionsMatch: boolean } | null;
  core: { yearsAsCustomer: number; stableSalaryInflow: boolean } | null;
}
```

- A provider whose result is `unavailable` has `null`. The existing
  `providers` status field stays, so the console tests that read it are
  unchanged.
- The view copies named fields only, never the snapshot object. Any field a
  future snapshot adds therefore needs a deliberate change before it shows.
- Staff already see applicant data on the case page. Nothing is logged
  (non-negotiable 13).

**Console:** each row of the Providers list gets a muted second line with the
facts:
- bureau: "Thin file · ₱3,500.00 a month in obligations · no default · no
  recent missed payment";
- KYC/AML: "No sanctions match";
- core: "2 years as a customer · no stable salary inflow".

An unavailable provider keeps its "Unavailable" pill and gets no second line.
The "Simulated provider data" label stays under the list (U3).

## D2. Decline reason codes

| Code | Label |
|---|---|
| `CAPACITY_TO_REPAY` | Income does not support the repayments |
| `CREDIT_HISTORY` | Credit history does not meet policy |
| `INSUFFICIENT_INFORMATION` | Not enough verified information to approve |
| `OUTSIDE_POLICY` | Outside lending policy |
| `OTHER` | Other (see reason) |

The codes and labels live in `referrals/decline-reasons.ts`, next to
`override-reasons.ts`.

**API:**
- `DeclineReferralDto` gains `reasonCode`, validated with `@IsIn` and
  answering 400 with an `errors` entry for `reasonCode`.
- The service stores the code.
- The view's `decision` gains `reasonCode` and `reasonLabel`. Both are `null`
  for approvals and for declines stored before this change.

**Migration** `AddReferralDeclineReasonCode` (timestamp after `1796360400000`):

```sql
CREATE TYPE decline_reason AS ENUM ('CAPACITY_TO_REPAY','CREDIT_HISTORY','INSUFFICIENT_INFORMATION','OUTSIDE_POLICY','OTHER');
ALTER TABLE referral_decision ADD COLUMN reason_code decline_reason NULL;
ALTER TABLE referral_decision ADD CONSTRAINT ck_referral_decision_reason_code
  CHECK ((outcome = 'DECLINED') = (reason_code IS NOT NULL)) NOT VALID;
```

- `NOT VALID` leaves existing declines (no code) alone and checks every new
  row. Approvals keep `NULL`.
- The table's append-only triggers refuse `UPDATE`, but adding a column is
  DDL, which the triggers don't fire on. No existing row is rewritten (a
  nullable column with no default).
- `down` refuses while any row holds a reason code (as `AddTestAdminRole`'s
  `down` does), because dropping the column would erase approvers' codes from
  an append-only table and a re-run `up` (NOT VALID) would accept the rows
  without them. On a database with no codes, it drops the constraint, then the
  column, then the type. Corrected in place before merge under A-69 (code
  review).
- No applied migration is edited.

**Console:** the approver's panel holds a "Decline reason" Select and the
reason Textarea, both in one react-hook-form form with a Zod schema. "Decline"
(an `ActionButton`) stays disabled until the schema passes. The confirm
dialog then sends `{ reasonCode, reason }`. The decided case's referral part
shows the code's label in parentheses before the quoted reason ("Declined by
Rina Aquino, <time> (Income does not support the repayments): “…”").

## D3. History labels

`HISTORY_ACTION_LABEL` changes four entries:
- `LOAN_BOOKED` → "Loan booked in the simulated core";
- `BOOKING_FAILED` → "Booking failed at the simulated core";
- `LOAN_DISBURSED` → "Loan disbursed (simulated)";
- `DISBURSEMENT_FAILED` → "Disbursement failed (simulated)".

The stored action codes are unchanged.

## D4. Offer rates by product configuration version

`product.ts` exports
`MONTHLY_RATE_BP_BY_VERSION: Readonly<Record<string, Readonly<Record<'A'|'B'|'C', number>>>> = { v1: MONTHLY_RATE_BP_BY_GRADE }`.

`offerTermsFor` takes the case's `productConfigVersion` and reads that
version's table, looked up with `Object.hasOwn` so a version string such as
`constructor` never resolves to a prototype property. An unknown version throws: it's a programming error, the
caller's normal error path gives a 500, and no case can hold one today,
because only `v1` exists. A unit test checks that `v1` gives today's rates
and that an unknown version throws.

## D5. Forms on react-hook-form with Zod

The recommendation form keeps the same fields, messages, test IDs, confirm
dialog and API error mapping:
- `useForm` holds the field state, and a Zod schema whose `superRefine` adds
  the counter-offer and override rules is checked with `safeParse` on submit,
  synchronously, so the dialog or the errors show in the same event (the
  existing tests expect that). No `zodResolver`, because `handleSubmit`
  validates asynchronously. The decline form and the booking checklist use
  the same pattern: `useWatch` values checked with `safeParse` enable their
  buttons;
- API field errors go through `setError`;
- the custom `Select` and the `RadioCard`s are driven by `Controller` or
  `watch` and `setValue`.

The existing tests must pass unchanged. That is the check that behaviour is
the same.

The booking checklist and reject reason use `useForm` too, with
`ActionButton` enabled by the schema. Their tests are also unchanged.

## D6. CI skips `verify` for docs-only pull requests

A `changes` job runs on every event. For `pull_request` it checks out with
`fetch-depth: 0` and runs `git diff --name-only --no-renames origin/$BASE...HEAD`.
`--no-renames` lists both sides of a move, so moving code into `docs/` still
counts as a code change (code review). It
outputs `code=true` when any path falls outside:
- `docs/**`
- `openspec/**`
- `.claude/**`
- `**/*.md`
- `.github/pull_request_template.md`

`verify` runs `needs: changes` with
`if: github.event_name != 'pull_request' || needs.changes.outputs.code == 'true'`.
`security` stays unconditional, because a docs-only diff can still leak a
secret. `openspec/**` is safe to skip only while `verify` runs no
`openspec validate`; if that is ever added, `openspec/**` leaves the skip list. A push to `main` always runs everything. A change to `ci.yml` counts
as code, so CI changes are always verified.

## D7. Recorded decisions (docs)

| ID | Decision | Owner |
|---|---|---|
| A-71 | Offer interest and total come from lending's money module, standing in for the core's calculation API (PRD); ADR-001 R8 | Approved by Nathalia (2026-11-29) |
| A-72 | The approver's decline needs a reason code (D2 list) and a reason, every time, including when confirming the officer's decline recommendation (the case then holds the officer's override code and the approver's decline code) | Nathalia chose (2026-11-29) |
| A-73 | Only the officer counter-offers; the approver approves or declines. An approval above authority is blocked (V4), not escalated; an approver with enough authority acts from the shared queue (A-48) | Claude; confirmed by Nathalia (2026-11-29) |
| A-74 | Submitting an application has no confirm dialog. It moves no money, an idempotency key protects it, and the decision shows at once. U1 dialogs cover recommend, approve, decline, borrower actions and booking | Claude; confirmed by Nathalia (2026-11-29) |
| A-75 | Reason labels are written for staff. Borrower-safe decline wording is deferred with the borrower app (no borrower surface in this MVP) | Claude; confirmed by Nathalia (2026-11-29) |
| A-76 | Offer rates follow the case's product configuration version (D4) | Claude; confirmed by Nathalia (2026-11-29) |
| A-77 | CI skips `verify` on docs-only pull requests (D6) | Approved by Nathalia with ADR-006 R5 (2026-11-29) |

The ADR edits (ADR-001 R6/R8, ADR-005 R2, new ADR-006) were approved by
Nathalia on 2026-11-29 and say so in each ADR.

**ADR-006 "Deviations from the reference stack":**
- R1: no shadcn/ui or Radix. The console uses hand-built components on the
  fixed WhiteBank tokens, and a test rejects any colour outside them (A-58),
  so a second token system would clash.
- R2: no shared `packages/ui`. There is one web app, and a package earns its
  keep only with a second consumer.
- R3: integer centavos instead of decimal.js (ADR-001 R1).
- R4: Node 26. It satisfies "22 or later", and CI uses the same `.nvmrc`.
- R5: CI is scoped by path (D6), not per Turborepo package. The full suite
  takes about 4 minutes.
- R6: the API's `lint` is `tsc` plus the port-boundary unit test, not ESLint.
  The kit asks for ESLint on web apps.

## D8. Deployment

Nathalia will give the dev environment's details later. The README gets a
"Deployment" section with the required environment variables and steps
(single API instance, because fault modes and simulator key memory live in
process memory), the URL left blank. Deploy config follows in its own change
once the details arrive.
