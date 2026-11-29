# Proposal: tolerate-api-skew

## Why

On 30 Nov 2026, merging PR #11 rebuilt the console on Vercel at once. The API
on Railway kept running the old version until `railway up` finished. For
those minutes the new decision card read `decision.replay.identical` from an
API that does not send `replay`.

Every case page with a decision crashed: Vercel logged `TypeError: Cannot read
properties of undefined (reading 'identical')` 14 times. An approver saw the
error page on a case within her authority, and read it as being refused.

The console deploys on every merge to `main` and the API is deployed by hand,
so this skew will happen again.

## What Changes

- The decision card shows the replay check only when the API sends one. A
  decision without `replay` shows the rest of the card, with no replay row
  and no crash.
- `earlierDecisions` and `referral.canDecideAgain` already degrade safely
  (an empty list, no button). A test pins that.
- README "Deployment" states the order: deploy the API (`railway up`) from the
  branch before merging a PR whose console reads new API fields. New API
  fields are additive, so an old console ignores them.

## Capabilities

### Modified Capabilities

- `staff-console`: "The decision card shows the replay check and earlier
  decisions" gains a scenario for a decision without a replay check.

## Acceptance criteria

D8, U2 (errors are understandable: the page must not fail).

## Modules that change

`apps/backoffice/src/app/cases/[id]/decision-section.tsx` and its tests;
`apps/backoffice/src/lib/cases.ts` (the type marks `replay` optional, since an
older API may omit it); README.

## ADR rules relied on

ADR-002 R8: the UI is never the control. Nothing in the API changes.

## Out of scope and assumptions

- Automatic API deploys from `main` (Railway's GitHub app). Installing it is
  the user's choice.
- A-80: the console tolerates any field added to the API by the last change
  being missing, by showing less, never by failing. This matters because the
  two deploy separately (Claude, under Nathalia's "yes continue", 30 Nov
  2026).
