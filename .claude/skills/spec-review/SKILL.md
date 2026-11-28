---
name: spec-review
description: Review an implemented OpenSpec change against its proposal, tasks and spec deltas. Use after /openspec-apply-change and before code review. Run it in a fresh session, not the one that wrote the code.
---

# Spec review

Input: a change id under `openspec/changes/<id>/`.
Cite file:line on every finding. Do not edit code.

1. Every task in tasks.md is checked and really done in the diff.
2. Every Requirement and Scenario in the spec deltas is implemented.
3. Every Scenario has a test, named with its AC ID, that would fail without the change.
   Open the test and check the assertion, not only the name.
4. Unhappy paths in the scenarios (wrong role, invalid input, limit breached,
   provider failure) are tested through the API, not only in unit tests.
5. The diff does nothing the specs do not describe.
6. Docs describing the changed behavior are updated (`docs/`, AGENTS.md "Where to edit").
7. `pnpm exec openspec validate <id> --strict` passes.

Output: findings marked **blocking** or **non-blocking**, or "Clean."
