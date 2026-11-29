# Design: close-audit-gaps

## Context

- `CaseDecisionService.decide` (apps/api/src/cases/case-decision.service.ts)
  decides a `SUBMITTED` case. It gathers provider data with no lock held, then
  one transaction:
  1. locks the case,
  2. re-checks the status,
  3. inserts a `decision_record`,
  4. moves the case through `CaseTransitionService.apply` with its history entry.
- `decision_record` has no unique constraint on `case_id`. Every reader takes
  the latest by `decided_at DESC` (cases, offers, booking, queues, referrals,
  and the `TieReferralDecisionTerms` trigger). So appending a second record
  needs no migration.
- `replay()` (apps/api/src/decision/replay.ts) is pure. It is used only by
  tests today.

## Decisions

### D1 A separate route, `POST /cases/:id/decision/rerun`

`POST /cases/:id/decision` keeps its meaning ("decide a case still in
Submitted"; B7 says it answers 409 on any decided case). The new route has the
same guards as Run decision:
- `@Roles('LOAN_OFFICER')`;
- `assertCreator`, so another officer gets 404 and other roles get 403;
- no request body, like Run decision.

It returns the case view (200).

### D2 Eligibility, checked twice

Before calling the providers, and again inside the transaction after locking
the case:
- status is `REFERRED`;
- the latest decision's reason codes include one of `PROVIDER_UNAVAILABLE_CODES`
  (`BUREAU_UNAVAILABLE`, `AML_UNAVAILABLE`, `CORE_UNAVAILABLE`), a new export
  from `decision/reason-codes.ts`;
- no `recommendation` row exists for the case.

Inside the transaction, the latest decision ID must also equal the one
checked before the provider calls. That makes two simultaneous reruns apply
once: the second finds a newer record and gets 409.

A recommendation already locks the case (`transitions.lock`), so a rerun and
a recommendation are serialized. If the recommendation commits first, the
rerun sees it and gets 409. If a rerun commits first:
- when it ends `REFERRED → REFERRED`, the waiting recommendation goes through
  against the new decision (it reads the latest decision after the lock).
  This is intended: the officer recommends on the newest decision.
- when it ends `APPROVED` or `AUTO_DECLINED`, the recommendation gets 409
  (status no longer `REFERRED`).

Conflict detail: "This case can be decided again only while it is referred
because a provider was unavailable, before any recommendation."

### D3 Inputs

The application fields and the as-of date are taken from the stored latest
record's `inputs.application`, not recomputed. This keeps the application
date (A-79), and the case row's amount, tenor and income cannot differ anyway.
Provider answers are fresh from the gateway. Versions are `CURRENT_VERSIONS`.

`DecisionService.evaluate` already takes `(applicantId, application)`, so it
is reused unchanged.

### D4 Decide-again transitions are gated by their action

`CASE_TRANSITIONS` (the general table, docs/domain.md §9) is **unchanged**.
`CaseTransitionService.apply` only checks `isAllowedTransition(current, to)`,
with no expected `from`. So opening `REFERRED → APPROVED` there would let a
stale caller that meant `SUBMITTED → APPROVED` succeed after another
transaction moved the case to `REFERRED`. That would break the B7 concurrent
scenario (`case-lifecycle.e2e-spec.ts`) and non-negotiable 10.

Instead, `case-transitions.ts` gains a second, small table:

```ts
export const RERUN_TRANSITIONS = {
  REFERRED: { DECISION_RERUN_AUTO_APPROVED: 'APPROVED', DECISION_RERUN_AUTO_DECLINED: 'AUTO_DECLINED', DECISION_RERUN_REFERRED: 'REFERRED' },
} as const;
```

`isAllowedTransition(from, to, action?)` allows a move when it is in
`CASE_TRANSITIONS`, or when `RERUN_TRANSITIONS[from][action] === to`.
`apply` passes `req.action`. Any other action on those moves still gets the
existing 409 message ("This case is REFERRED and cannot move to APPROVED.").
The existing edge-count assertions (16 in `case-transitions.spec.ts` and
`case-lifecycle.e2e-spec.ts`) and the concurrent test stay unchanged.
docs/domain.md §9 shows the three moves as "decide again (outage referral
only)".

Only `CaseDecisionService.redecide` uses the `DECISION_RERUN_*` actions, and
it re-checks the D2 conditions under the row lock.

### D5 Shared write path

`decide` and the new `redecide` share one private `store(m, caseId, evaluation,
action map, actor, requestId)` that inserts the record and applies the
transition. This keeps one place where a decision is written.

### D6 Replay check in the view

`toDecisionView` gains `replay: { identical: boolean }`. It is computed on
read by `replay()` on the stored inputs and versions, and compared field by
field (outcome, score, grade, DTI numerator and denominator, rule results,
reason codes) with what was stored.

If `replay()` throws (an unregistered version, which cannot be written
today), `identical` is `false` and a warn line is logged with the case ID.
The case read never fails because of it. The cost is one pure function call
per read.

### D7 Earlier decisions in the view

`CaseView.earlierDecisions` holds every record except the latest, oldest
first: `{ outcome, reasons: {code, label}[], rulesetVersion, scorecardVersion,
decidedAt }`. It is empty for a case with fewer than two records. The case
loader reads all records for the case ordered `decided_at ASC, id ASC`; the
last one is the decision.

### D8 Referral view flag

`ReferralView.canDecideAgain` is `true` when the D2 conditions hold (status
`REFERRED`, latest has an unavailable code, no recommendation). One exported
function, `canDecideAgain(status, latestReasonCodes, hasRecommendation)` in
`cases/case-decision.service.ts`, is used by both the view and the API check,
so they cannot drift apart. The console
shows the button only for the creating officer. The API still decides
(ADR-002 R8).

### D9 Console

- Referral card: when `canDecideAgain` and the viewer is the creating officer,
  show a warn callout ("A provider was unavailable when this case was decided.
  Once it is back, decide the case again; a new decision is stored and the
  first is kept.") and an `ActionButton` with action `decision/rerun`, label
  "Decide again" and a confirm dialog. `ActionButton` posts `{}` as JSON. The
  route takes no DTO, and the global pipes accept an empty object.
  The existing decline-only callout stays: the officer may still decline.
- Decision card:
  - a "Replay check" row: "Identical: the stored inputs give the same result
    with {ruleset} · {scorecard}" with an ok tone, or "Does not match" with a
    bad tone;
  - an "Earlier decisions" list when non-empty.
- `history-labels.ts`: plain labels for the three actions. The existing B6
  test fails if any is missing.
- `next-step.ts`: on a `REFERRED` case with `canDecideAgain`, the creating
  officer's next step reads "A provider was unavailable. Decide the case again
  once it is back, or recommend decline."

### D10 Docs

- AC X3 is added to docs/acceptance-criteria.md in task group 1, before tests
  cite it.
- ADR-004 R3 gets a dated amendment line ("Amended 2026-11-29 (close-audit-gaps):
  one record per decision run; a case decided again keeps every record and
  shows the latest"), not a silent rewrite. R4 already says "A re-decision
  creates a new record".
- A-79 is marked as Claude's until Nathalia confirms it before archive (confirmed: "ok continue", 30 Nov 2026).

## Risks

- A rerun that hits the provider again during an outage stores another
  `REFERRED` record each time. This is acceptable: each record is an honest
  attempt, and the history shows each one.
- TypeScript readers order the latest decision by `decided_at DESC` only,
  while the trigger also breaks ties by `id`. Ties cannot happen (each
  decision is written in its own transaction, after the previous one
  committed, and `now()` is the transaction start). Adding the tiebreak to
  every reader is left as a follow-up.
- If a test fixture builds a decision record with an unknown version,
  `replay.identical` is false. Only the console's version-label test uses
  `ruleset-v2`, and that is a console fixture, not an API read.
