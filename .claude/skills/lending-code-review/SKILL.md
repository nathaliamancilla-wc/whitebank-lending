---
name: lending-code-review
description: Review the branch diff for this project's conventions, architecture, security, money and ADR rules. Use after spec review and manual testing are clean. Run it in a fresh session, not the one that wrote the code.
---

# Lending code review

Diff: `git diff main...HEAD` (or the staged/working diff if on main).
Cite the rule behind every finding: an AGENTS.md non-negotiable number,
an ADR rule (ADR-001 R2), or a convention below. Do not edit code.

- **Placement:** code sits where AGENTS.md "Where to edit" says.
- **Decisions:** nothing breaks an accepted rule in `docs/adr/`.
- **Authorization:** every new endpoint declares its roles; the service layer
  re-checks authority limits and maker-checker; the actor comes from the session.
- **Money:** no `number` arithmetic on amounts; centavos or decimal.js only;
  rounding goes through the one documented helper.
- **Consistency:** state change, history entry and created records share one
  transaction; illegal transitions return 409; booking and disbursement use an
  idempotency key backed by a unique constraint.
- **Simulators:** workflow and decision code import ports from
  `@whitebank/contracts`, never a simulator class.
- **Input:** every request body is a class-validator DTO; nothing trusts the client.
- **Errors:** RFC 9457 problem details via the global filter; readable `detail`;
  no stack traces or internals to the client.
- **Logging:** no secrets or personal data in logs; request ID present.
- **Tests:** real assertions, AC ID in the test name, nothing skipped or weakened;
  unauthorized and invalid cases covered.
- **Conventions:** TypeScript strict, no `any` without a comment saying why,
  Conventional Commit messages.

Output: findings ranked most severe first, each with file:line, the rule, and a
suggested fix. Or "Clean."
