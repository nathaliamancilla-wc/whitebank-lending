# Tasks: tolerate-api-skew

## 1. Console

- [x] 1.1 `lib/cases.ts`: `replay` optional on `DecisionView`; `decision-section.tsx` `ReplayCheck` renders nothing without it (design D1)
- [x] 1.2 Test `U2: a case from an older API still shows its decision` in `case-page.test.tsx` (approver viewer, a referred case without `replay`, `earlierDecisions` and `canDecideAgain`); the three existing D8 decision-card tests still pass

## 2. Docs

- [x] 2.1 README "Deployment": deploy order (design D2); docs/assumptions.md A-80; evidence-log row
- [x] 2.2 `pnpm build && pnpm test` green
