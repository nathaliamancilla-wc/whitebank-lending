# Tasks: close-audit-gaps

## 1. Interfaces and contracts

- [x] 1.1 `decision/reason-codes.ts`: export `PROVIDER_UNAVAILABLE_CODES`; `cases/decision.view.ts`: add `replay: { identical: boolean }` to `DecisionView`; `cases/case.view.ts`: add `earlierDecisions`; `cases/case-referral.view.ts`: add `canDecideAgain`
- [x] 1.2 `cases/case-transitions.ts`: `RERUN_TRANSITIONS` and `isAllowedTransition(from, to, action?)` (design D4; `CASE_TRANSITIONS` unchanged); `CaseTransitionService.apply` passes the action; docs/domain.md §9 shows the three decide-again moves
- [x] 1.3 docs/acceptance-criteria.md: add X3 (before any test cites it)
- [x] 1.4 Console types in `apps/backoffice/src/lib/cases.ts` for the three new fields

## 2. API implementation

- [x] 2.1 `CaseDecisionService.redecide` with the shared `store` path (design D2, D3, D5), rerun action names (D4), the conflict detail and the shared `canDecideAgain` function (D8)
- [x] 2.2 `CasesService.redecide` (assertCreator, then redecide, then view) and route `POST /cases/:id/decision/rerun` (`@Roles('LOAN_OFFICER')`)
- [x] 2.3 Case loader reads all decision records; `toDecisionView` computes the replay check (D6); `earlierDecisions` (D7); `canDecideAgain` (D8)

## 3. API tests

- [x] 3.1 e2e `X3: deciding again after the bureau is back approves`
- [x] 3.2 e2e `X3: a provider that is still down refers again`
- [x] 3.3 e2e `X3: a knockout found on the new answers declines`
- [x] 3.4 e2e `X3: a normal referral found on the new answers goes to review`
- [x] 3.4a e2e `X3: a score below 600 found on the new answers declines`
- [x] 3.5 e2e `B7: deciding again outside an unrecommended outage referral is a conflict`
- [x] 3.6 e2e `R4: only the creating officer can decide a case again`
- [x] 3.7 e2e `B7: two attempts to decide again at once apply once`
- [x] 3.8 e2e `B6: a rerun whose history entry fails changes nothing`
- [x] 3.9 e2e `D8: the case shows an identical replay` and `D8: a decided-again case lists its earlier decision`
- [x] 3.10 e2e `X3: the referral part says when a case can be decided again`
- [x] 3.11 unit `B7: a referred case moves to a decision only by deciding again` (isAllowedTransition with and without rerun actions); e2e in `case-lifecycle.e2e-spec.ts`: `B7: a referred case moves to a decision only by deciding again` (a stale `apply` with a non-rerun action from `REFERRED` to each of `APPROVED`, `AUTO_DECLINED`, `REFERRED`, plus `SIGNED` and `BOOKED`) and `B7: deciding again moves a referred case along its own transitions`. The existing B7 tests (edge count 16, concurrent transitions) stay unchanged and must still pass
- [x] 3.12 unit: replay check reports `identical: false` for a stored result that differs, and for an unknown version

## 4. Console

- [x] 4.1 Referral card: decide-again callout and `ActionButton` (design D9); next-step text, tested by `X3: the next action points to deciding again`
- [x] 4.2 Decision card: replay check row and earlier decisions list
- [x] 4.3 History labels for `DECISION_RERUN_AUTO_APPROVED`, `DECISION_RERUN_AUTO_DECLINED`, `DECISION_RERUN_REFERRED`
- [x] 4.4 Tests `U1: deciding again asks first`, `U1: cancelling decide again changes nothing`, `R4: only the creating officer sees Decide again`
- [x] 4.5 Console fixtures gain `replay` and `earlierDecisions`; tests `D8: the decision card shows an identical replay`, `D8: the decision card warns when a replay differs`, `D8: the decision card lists an earlier decision`

## 5. Docs and verification

- [x] 5.1 docs/assumptions.md A-79 (and A-45 note), marked Claude's until Nathalia confirms; docs/domain.md §5.5, §6; ADR-004 dated amendment line for R3 (design D10)
- [ ] 5.2 docs/VERIFICATION.md: gaps 1 and 2 re-verified live (outage → rerun → approved; replay identical in `GET /cases/:id`), status updated
- [ ] 5.3 `pnpm build && pnpm test` green; browser walk (F1, F2, outage → decide again) recorded in `verification.md`; evidence-log row
