# Design: add-referral-approval

## Context

After slice 4, a referred case sits in `REFERRED`. The state machine
(`cases/case-transitions.ts`) already lists `REFERRED → PENDING_APPROVAL →
APPROVED | DECLINED`; `CaseTransitionService.apply` locks the case row,
re-checks the move and writes status plus history on the caller's
`EntityManager`. The approvals queue endpoint exists and returns an empty
list. `canViewCase` gives approvers nothing. `offerTermsFor` and
`computeChecklist` accept only `AUTO_APPROVED` decisions (A-38 left the
referral terms to this slice). Seeded approvers carry `authority_centavos`
and `allowed_grades` on `staff_user` since slice 1. `AuthenticatedUser` has
`authorityCentavos` but not the grades.

## Goals / Non-Goals

Goals: V1–V4, R2, R5 for overrides, F2 end to end; authority and recommender
checks in the service inside the transaction (ADR-002 R5) with a database
backstop for recommender ≠ approver; append-only review records; the two
carried-over known issues.

Non-goals: requests for more information, returning a case to the officer,
multi-level approval, changing a decision, console redesign.

## Decisions

### D1. A `referrals` module; the case view and visibility stay in `cases/`

- `apps/api/src/referrals/`: `ReferralsController`, `ReferralsService`,
  `approval-rule.ts` (pure authority rule, D4), `override-reasons.ts` (codes
  and labels), `recommendation.entity.ts`, `referral-decision.entity.ts`,
  `referrals.dto.ts`. `ReferralsModule` imports `CasesModule` (as offers and
  booking do) and is registered in `AppModule`.
- Routes, each `@Roles`, `JsonOnlyGuard`, `caseIdPipe`, `@HttpCode(200)`,
  returning `CaseView`, actor from `@CurrentUser()` only:

  | Route | Role | Body |
  |---|---|---|
  | `POST /cases/:id/referral/recommendation` | `LOAN_OFFICER` | `RecommendationDto` |
  | `POST /cases/:id/referral/approval` | `APPROVER` | `EmptyBodyDto` |
  | `POST /cases/:id/referral/decline` | `APPROVER` | `DeclineReferralDto` (`reason`) |

  All three sit under `/referral/` so the approver's decline cannot be
  confused with the borrower's `POST /cases/:id/offer/decline`.

- `cases/` gains `case-referral.view.ts` (the referral part of the view,
  entity imports only, the same pattern as `case-booking.view.ts`) and the
  visibility change (D5).

Rejected: putting review in `decision/` (that module only evaluates; ADR-004
keeps decision records machine-only) or in `cases/` (one module per feature).

### D2. Data model (one migration `CreateReferralReview`)

Enum types `recommendation_kind` (`APPROVE_AS_REQUESTED`, `COUNTER_OFFER`,
`DECLINE`), `override_reason` (`INCOME_NOT_SUFFICIENT`,
`THIN_FILE_REDUCE_EXPOSURE`, `POLICY_EXCEPTION`, `OTHER`), `referral_outcome`
(`APPROVED`, `DECLINED`).

| Table | Columns and constraints |
|---|---|
| `recommendation` | `id` uuid PK; `case_id` NOT NULL → loan_case, UNIQUE (one per case: there is no path back to Referred); `kind` NOT NULL; `amount_centavos` bigint NULL CHECK > 0; `tenor_months` smallint NULL; `override_reason` NULL; `rationale` text NULL CHECK `char_length` 1–500; `recommended_by` NOT NULL → staff_user; `request_id` NOT NULL; `recommended_at` NOT NULL; CHECK (`kind = 'DECLINE'`) = (`amount_centavos IS NULL`); CHECK (`amount_centavos IS NULL`) = (`tenor_months IS NULL`); CHECK (`kind = 'APPROVE_AS_REQUESTED'`) = (`override_reason IS NULL`); CHECK (`override_reason IS NULL`) = (`rationale IS NULL`); UNIQUE (`id`, `case_id`, `recommended_by`) |
| `referral_decision` | `id` uuid PK; `recommendation_id` NOT NULL UNIQUE; `case_id` NOT NULL UNIQUE; `recommended_by` NOT NULL; `decided_by` NOT NULL → staff_user; `outcome` NOT NULL; `amount_centavos` bigint NULL; `tenor_months` smallint NULL; `grade` char(1) NULL CHECK IN ('A','B','C'); `reason` text NULL CHECK `char_length` 1–500; `request_id` NOT NULL; `decided_at` NOT NULL; FK (`recommendation_id`, `case_id`, `recommended_by`) → recommendation (`id`, `case_id`, `recommended_by`); CHECK `decided_by <> recommended_by`; CHECK (`outcome = 'APPROVED'`) = (amount, tenor and grade NOT NULL and reason NULL); CHECK (`outcome = 'DECLINED'`) = (reason NOT NULL and amount, tenor and grade NULL) |

The recommendation stores the terms for both approve kinds (for "approve as
requested", a copy of the requested amount and tenor), so the approver's
check and the approval read one place. `referral_decision` copies the case
and recommender through the composite foreign key, exactly as
`booking_check` does for the maker (add-booking D2): the copies cannot lie,
and the CHECK refuses a decider who is the recommender (R5 backstop; the
service answers 403 first). The four key columns are NOT NULL because
PostgreSQL skips a MATCH SIMPLE composite foreign key when any column is
NULL, and `decided_by <> NULL` is not false. Both tables get the row trigger
`BEFORE UPDATE OR DELETE` and the statement trigger `BEFORE TRUNCATE` with
the existing `refuse_append_only_change()` (A-36). The `down` drops them.

### D3. Recommendation validation in three layers

1. `RecommendationDto` (global ValidationPipe, whitelist, forbid unknown;
   `@IsOptional` skips `null` as well as `undefined`, so layer 2 decides about null):
   `kind` required and one of the three; `amountCentavos`, `tenorMonths`
   optional integers; `overrideReasonCode` optional string, one of the four
   codes; `rationale` optional string, `\S`, at most 500 characters.
2. Shape by kind, in the service before any database read, with a new
   `fieldErrors(entries)` helper in `common/field-error.ts` (400, one entry
   per field; `fieldError` stays for one field). A field is *sent* when its
   key is in the body, even with `null`, implemented as `value !== undefined`
   (with ES2022 class fields every declared DTO field is an own property, so
   `key in dto` is always true; JSON cannot carry `undefined`); a *required*
   field needs a non-null value: approve as requested refuses `amountCentavos`, `tenorMonths`,
   `overrideReasonCode`, `rationale` (an entry per extra field); counter-offer
   and decline require `overrideReasonCode` and `rationale` (an entry for
   each missing); decline refuses terms; counter-offer requires both terms.
3. Against the case, inside the transaction after the lock: status must be
   `REFERRED` (409); a decision grade outside A–C allows only `DECLINE` (409,
   A-45); counter-offer terms (A-47): amount a multiple of 100, at least
   `AMOUNT_MIN_CENTAVOS`, at most the case's amount, tenor from
   `TENOR_MIN_MONTHS` to `TENOR_MAX_MONTHS`, and not both equal to the
   request (400 on `amountCentavos`).

Messages are fixed text in `override-reasons.ts` / `product.ts`, never
computed from centavos (ADR-001 R7). The rationale is stored trimmed.

Before the lock: visibility and the creator check (D5). Order overall:
body 400 → 404 → shape 400 → lock → 409 → terms 400 → insert + transition.

### D4. The authority rule is one pure function

```ts
type ApprovalBlock = 'DECLINE_RECOMMENDED' | 'NO_APPROVABLE_GRADE' | 'ABOVE_AUTHORITY' | 'GRADE_NOT_ALLOWED';
approvalBlock(
  approver: { authorityCentavos: number | null; allowedGrades: string[] | null },
  recommendation: { kind: RecommendationKind; amountCentavos: number | null },
  grade: Grade | null,
): ApprovalBlock | null
```

Checked in that order. `null` or missing authority blocks as
`ABOVE_AUTHORITY`; `null` or missing allowed grades block as
`GRADE_NOT_ALLOWED`. The service maps the first two to 409 and the last two
to 403 with fixed details. The approvals queue uses the same function to flag
items, and the console mirrors it only to hide the button (ADR-002 R8).

Approve and decline do not use `assertVisible` before the lock (an approver
who lost a race to another approver could no longer see the case and would
get 404). Instead, inside the transaction after the lock: no case, or a case
with no recommendation → 404 "Case not found." with the usual IDs-only warn
line for an existing case; a recommendation but status not
`PENDING_APPROVAL` → 409 with the fixed detail "This case is no longer awaiting
approval." (never `CaseTransitionService`'s text, which names the status and
would tell the loser whether the case was approved or declined; A-57). Every case with a recommendation has been visible
to every approver, so the 409 reveals nothing an approver could not have
seen (A-19 still holds for cases never put before approvers).

Approve, in `ReferralsService.approve`: transaction: lock → recommendation
(404 if none) → status `PENDING_APPROVAL` (409) → recommender check
(403, D6) → latest decision's grade → approver's `staff_user` row read in the
same transaction (authority and grades from the database, not the session)
→ `approvalBlock` → insert `referral_decision` (`APPROVED`, the
recommendation's amount and tenor, the decision's grade) → transition to
`APPROVED`, action `REFERRAL_APPROVED`.

Decline: transaction: lock → recommendation (404 if none) → status (409) → recommender
check (403) → insert (`DECLINED`, reason trimmed) → transition to `DECLINED`,
action `REFERRAL_DECLINED`. No authority check (A-51).

Recommend: transition `REFERRED → PENDING_APPROVAL` with action
`RECOMMENDED_APPROVE_AS_REQUESTED`, `RECOMMENDED_COUNTER_OFFER` or
`RECOMMENDED_DECLINE`.

Concurrency: every action re-checks the status after the row lock, so two
recommendations, or an approve racing a decline, apply once and the other
gets 409; the unique constraints on `case_id` are the backstop.

### D5. Visibility and the explicit creator check

`canViewCase(user, case, facts)` gains `facts: { decidedBy: string | null }`:
approvers see `PENDING_APPROVAL` cases and cases where `decidedBy` is their
ID (A-48, A-49). Officers and operations are unchanged (A-53). `assertVisible`
reads `referral_decision.decided_by` only for approvers.

`CasesService.assertCreator(id, actor, trace)` (used before the lock by
officer actions, where no second actor can move the case out of sight):
`assertVisible`, then
`createdBy === actor.id`, else the same 404 and the same IDs-only warn line
(A-19, A-54). Used by run decision, offer acceptance and decline, and
recommend. Roles are still enforced by `@Roles` first, so an approver who can
see a case they approved still gets 403 on the borrower actions.

### D6. Recommender ≠ approver, compared by stored IDs

Approve and decline refuse `actor.id === recommendation.recommendedBy` with
403 "You recommended this case, so another user must approve or decline it."
and an IDs-only warn line. Roles make this unreachable for seeded users; the
R5 e2e test sets up a recommendation row by Rina directly in SQL (insert into
`recommendation` and an update of `loan_case.status`, which is not
append-only) to prove the service check, and an SQL insert proves the CHECK.
The same SQL arrangement (an approve-as-requested recommendation by Paolo on
an ungraded outage referral) exercises `NO_APPROVABLE_GRADE` through the API.

### D7. Approved terms into offer, checklist and booking

- `offerTermsFor(case, decision, referralDecision)`: `AUTO_APPROVED` with a
  rated grade → the case's terms (unchanged); `REFERRED` with an `APPROVED`
  referral decision → its amount, tenor and grade; otherwise `null`. Rate and
  interest from `MONTHLY_RATE_BP_BY_GRADE` and `money.ts` as today.
- `computeChecklist(decision, referralDecision, acceptance)`:
  `decisionComplete` is true for `AUTO_APPROVED` or an `APPROVED` referral
  decision.
- Callers updated: `loadBookingParts`, `OffersService.accept`,
  `BookingService.prepare` each read the case's `referral_decision`.
- Booking already books from `offer_acceptance` (A-38), so the counter-offer
  reaches the core with no booking change.

### D8. Case view: the referral part

```ts
referral: {
  automatedRecommendation: { kind: 'APPROVE_AS_REQUESTED'; amountCentavos; tenorMonths };
  approvableGrade: boolean;
  recommendation: { kind; amountCentavos | null; tenorMonths | null;
    overrideReason: { code; label } | null; rationale: string | null;
    recommendedBy: Person; recommendedAt } | null;
  decision: { outcome: 'APPROVED' | 'DECLINED'; amountCentavos | null; tenorMonths | null;
    grade | null; reason: string | null; decidedBy: Person; decidedAt } | null;
} | null   // null unless the latest decision's outcome is REFERRED
```

The rationale and reason are free text shown to staff in the case view only;
they are never logged (non-negotiable 13).

### D9. Queues

- Approvals: `PENDING_APPROVAL` cases with their recommendation, ordered by
  `recommended_at` ASC then case number. Item: `id`, `reference`,
  `applicantName`, `requested { amountCentavos, tenorMonths }`,
  `recommendation { kind, amountCentavos, tenorMonths, overrideReason,
  recommendedBy, recommendedAt }`, `score`, `grade`, `approvable`,
  `notApprovableReason` (`ApprovalBlock | null`, from D4 with the signed-in
  approver's `staff_user` row).
- Bookings: `BOOKED` joins stage `EXCEPTION` (A-55); `amountCentavos` and
  `tenorMonths` come from the case's `offer_acceptance` (every listed status is
  Signed or later, so it exists; A-56).
- A `PENDING_APPROVAL` case with no recommendation (impossible through the API)
  is left out of the approvals queue with one warn line holding the case ID
  only, so it never vanishes without a trace (review round).

### D10. Console (existing plain style)

- `lib/cases.ts`: `ReferralView`, `ApprovalQueueItem`, recommendation kind and
  override reason labels (the form's options; the API returns the stored
  label), `approvalBlockFor(viewer, referral, grade)` mirroring D4 for
  display, `PENDING_APPROVAL` and `DECLINED` labels already exist.
- `cases/[id]/referral-section.tsx`: "Referral review": why referred (decision
  reason labels), the automated recommendation, the recommendation and the
  approver's decision when present.
- `cases/[id]/recommendation-form.tsx` (client), shown to the creating
  officer on `REFERRED`: three radio options; counter-offer amount (pesos,
  `parsePesos`) and tenor; reason select and rationale textarea for
  overrides; local required-field messages; submit opens `ConfirmDialog`;
  API 400 field errors are shown next to their fields.
- `cases/[id]/approval-actions.tsx` (client), shown to approvers on
  `PENDING_APPROVAL`: "Approve" (`ActionButton`, hidden with a note when
  `approvalBlockFor` blocks) and "Decline" with a reason textarea behind a
  confirm dialog.
- `queues/queue-view.tsx`: approvals rows with requested and recommended
  terms, kind, recommender and the flag text.

### D11. Logging

403 for authority or recommender: one warn line
`[requestId] METHOD route approval refused reason=<BLOCK> user=<id> case=<id>`,
route pattern e.g. `/cases/:id/referral/approval`
(or `recommender refused`). Never the applicant name, amounts, rationale or
reason (non-negotiable 13, the R6 scenario).

### D12. Carried-over known issues

- PR #3 known issue 5: D5's `assertCreator` on run decision and the borrower
  actions (A-54).
- PR #4 known issue 1: D9's `BOOKED` in Exceptions (A-55); the case page's
  "Retry disbursement" already shows for `BOOKED`.

### D13. Trim before the length check, counted as the database counts (review round, amendment)

`RecommendationDto.rationale` and `DeclineReferralDto.reason` get a
class-transformer `@Transform` that trims a string value (other types pass
through unchanged). Nest's ValidationPipe runs `plainToClass` before
`validate` (`transform: true` is set), so the validators see the trimmed
text: only spaces fail `\S`. The length limit is a custom validator
`MaxCodePoints(500)` counting `Array.from(value).length` (Unicode code
points, what PostgreSQL `char_length` counts) instead of `MaxLength`, whose
validator.js `isLength` does not count U+FE0E/U+FE0F: with it, a 500-character
text containing those passed the DTO and then failed the database CHECK with
a 500 (verifier run 3, older issue). The service's own `.trim()` stays.
Found by both reviewers. The counter-offer's whole-peso check uses
`isWholePesos` from `common/money.ts` instead of `% 100` (ADR-001 R5).

### D14. The database ties an approval to its recommendation (amendment)

A new migration `TieReferralDecisionTerms` (the applied `CreateReferralReview`
is not edited):

- Named CHECKs `ck_recommendation_whole_pesos` and
  `ck_referral_decision_whole_pesos`: `amount_centavos % 100 = 0`
  (NULL-tolerant). No tenor range: product limits are not CHECKs, they belong
  to product configuration `v1` (add-loan-application design, CreateApplicantAndCase);
  the trigger ties the approved tenor to the recommendation, whose tenor the
  API validates against `v1`. Whole pesos is ADR-001's money rule, not a
  product limit.
- A `BEFORE INSERT` row trigger on `referral_decision` running
  `check_referral_decision_terms()` (created with `CREATE OR REPLACE`, since
  `db:reset` keeps functions): reads the recommendation by
  `recommendation_id`; for `outcome = 'APPROVED'` it raises
  `'referral_decision must follow its recommendation'` when the
  recommendation's kind is `DECLINE`, or its amount or tenor differ (`IS
  DISTINCT FROM`), or `grade` differs from the grade of the case's latest
  `decision_record` (by `decided_at`, then `id`, the same order the service
  uses; a case has one decision record through the API). A `DECLINED`
  decision needs no terms check (its CHECK already forbids terms).
- A BEFORE ROW trigger fires before the NOT NULL, CHECK and foreign-key
  checks, so a row the trigger refuses never reaches them. The existing
  backstop tests in `append-only.e2e-spec.ts` insert approvals on SQL-made
  cases with no decision record; they get a setup change (a `decision_record`
  with score and grade B for each case, as `ck_decision_record_score_grade`
  requires), their assertions unchanged. Their purpose (proving the
  recommender CHECK, the composite key and NOT NULL) still holds because the
  arranged rows now pass the trigger.
- `down` drops the trigger, the function and the two CHECKs.

The service already copies the recommendation's terms and the decision's grade
(D4); this is the backstop for a direct SQL write (code review note, ADR-001
R1, non-negotiable 12).

### D15. Array request bodies are refused (amendment; closes PR #4 known issue 2)

The installed body-parser 2.4.0 in strict mode (the default,
`lib/types/json.js`) only lets a body starting with `{` or `[` through, so an
array is the one non-object JSON value that reaches the app; `EmptyBodyDto`
let `[]` through because the ValidationPipe validates an array's elements.
New middleware `rejectArrayBodies` in `common/body-array.ts`, registered in
`configureApp` after `rejectReservedKeys` and before `bodyReadErrors`, answers
`req.is('application/json')` requests whose `req.body` is an array with a
fixed 400 "The request body must be a JSON object." No route takes an array
body today. The depth, null-character and reserved-name checks run first and
keep their own answers when they also apply (e.g. `[{"__proto__":1}]`). `{}`
is unaffected; a request with no body at all is still
answered 415 by `JsonOnlyGuard`, whose `req.is` is null without a body.

## Risks / Trade-offs

- [The console mirrors the authority rule] → it only hides a button; the API
  decides, and a unit test feeds both the same cases.
- [Ungraded referrals after an outage can only be declined (A-45)] → a real
  bank would re-run the decision; recorded as out of scope.
- [R5 cannot be reached through the API with seeded roles] → tested with a
  SQL-arranged recommendation plus the database CHECK.
- [Approvers can open cases they decided, through to disbursement] → read
  only; every action route still checks role and status.
- [Approve and decline lock the row before checking visibility] → any approver
  can briefly lock a case ID they send; harmless at MVP scale, and the lock is
  held only for the read.

## Migration Plan

`pnpm db:migrate` adds the migration on existing databases; the user's dev
API on :4000 needs a restart and `db:migrate` (still stale from slice 4).
Rollback: the migration's `down`.

## Open Questions

None: A-45 to A-57 are settled and confirmed by Nathalia. D13 to D15 were
added after the review round, at Nathalia's request.
