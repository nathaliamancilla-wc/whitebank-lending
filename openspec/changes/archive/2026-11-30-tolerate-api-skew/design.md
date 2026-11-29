# Design: tolerate-api-skew

## D1 Optional in the type, guarded at the one read

- `DecisionView.replay` becomes `replay?: { identical: boolean }` in
  `apps/backoffice/src/lib/cases.ts`.
- `ReplayCheck` returns null when `d.replay` is undefined, so TypeScript
  forces every reader to handle it.
- `earlierDecisions` and `canDecideAgain` are also optional in the type (a
  verifier note): TypeScript then makes every future reader handle a missing
  value. At runtime the card's default `earlier = []` and the falsy flag
  already cover an older API. The new U2 test renders a case without all
  three fields to pin it. Without the guard it fails with the production
  error.

## D2 Deploy order in the README

The "Deployment" redeploy bullet gains:
1. `railway up --service api` from the PR branch;
2. check that the change's new routes and fields answer;
3. then merge, and Vercel deploys the console.

API changes stay additive, so the old console keeps working against the new
API. The README names the 30 Nov incident in one line.
