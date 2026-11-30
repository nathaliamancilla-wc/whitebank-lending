# WhiteBank Lending - Agent Guide

WhiteBank Lending MVP: a staff web console that takes a personal loan from
application, through an automated credit decision and referral review, to
booking in a simulated core bank. Web only. Synthetic data only.

## Source of truth

Specs in `openspec/specs/**` win over code. Read the relevant spec before
changing behavior. Non-trivial changes need `openspec/changes/<id>/`
(proposal, tasks, spec deltas) before any code is written.

Read these only when the task calls for them (they are not auto-loaded):

| File | What it holds |
|---|---|
| `docs/acceptance-criteria.md` | AC IDs (R1, A1, D1, V1...). Cite them in scenarios and test names |
| `docs/domain.md` | Roles, product limits, scorecard, decision bands, states, money rule |
| `docs/adr/` | Binding decisions with numbered rules (ADR-001 R1...) |
| `docs/assumptions.md` | Where the brief is silent and what we assumed |
| `docs/ai-evidence-log.md` | One line per session: task, AI output, how it was verified |

Never paste or commit the PRD. It is confidential; `docs/domain.md` holds the
parts the MVP uses.

## Where to edit

| Change | Location |
|---|---|
| API endpoint, guard, service | `apps/api/src/<module>/` (one Nest module per feature) |
| Cross-cutting API concerns (errors, request ID, auth) | `apps/api/src/common/` |
| Route access: `@Public()`, `@Roles()`, `@CurrentUser()`, global session and role guards, throttle trackers, JSON-only guard | `apps/api/src/common/auth/` |
| Sign-in, sign-out, current user, session token and cookie, auth config | `apps/api/src/auth/` |
| Staff user entity, roles, landing queues, public user view | `apps/api/src/users/` |
| Role work queues (referrals, approvals, bookings) | `apps/api/src/queues/` |
| Seeded synthetic applicants and the applicant list | `apps/api/src/applicants/` |
| Loan case record, state machine, history, visibility, product `PL` `v1` limits (`product.ts`) | `apps/api/src/cases/` |
| Money checks, add-on interest and the schedule split: the one money module (all rounding) | `apps/api/src/common/money.ts` |
| Database connection, migration list, `db:migrate`/`db:reset` commands | `apps/api/src/database/` |
| Cross-case audit log (read-only, testing account) | `apps/api/src/audit/` (it reads `case_history`; nothing writes there) |
| Simulated external service (bureau, KYC/AML, core, e-sign, disbursement) | `apps/api/src/simulators/<provider>/`, implementing a port; port bindings, fault switches and the "Simulator controls" API in `apps/api/src/simulators/` |
| Decision engine, rule set and scorecard versions, reason codes and labels, decision records, provider gateway | `apps/api/src/decision/` (applying a decision to a case: `apps/api/src/cases/case-decision.service.ts`) |
| Referral review: officer recommendation and overrides, approval within authority, approver's decline, the authority rule | `apps/api/src/referrals/` (the case view's referral part: `apps/api/src/cases/case-referral.view.ts`) |
| Offer terms and the simulated borrower's answer (accept and e-sign, decline) | `apps/api/src/offers/` |
| Pre-booking checklist, maker-checker booking, core and disbursement steps, retries, idempotency keys, reply checks | `apps/api/src/booking/` (the case view's booking parts: `apps/api/src/cases/case-booking.view.ts`) |
| Bounded provider call and its timeout, shared by decision, offers and booking | `apps/api/src/common/bounded-call.ts` |
| Port interface for an external system | `packages/contracts/src/` |
| Database schema change | `apps/api/src/database/migrations/` (never edit an applied migration) |
| CI checks, the security job and the secret-scan allowlist | `.github/workflows/ci.yml`, `.gitleaks.toml` |
| Seed users and applicants | `apps/api/src/database/seed/` |
| Staff UI page | `apps/backoffice/src/app/` |
| Design tokens (the only colours; a test fails on any other) | `apps/backoffice/src/app/globals.css` |
| Shared UI components (Button, Select, DataTable, StatusPill, Card, Modal…), built only on the tokens in `globals.css` | `apps/backoffice/src/components/ui/` |
| App shell: sidebar menu per role (`nav-config.ts`), top bar, page header and breadcrumbs, getting-started card | `apps/backoffice/src/components/shell/` |
| API client used by the UI, and display-only helpers (status tones, pipeline, history labels, score bands, queue KPIs, next step) | `apps/backoffice/src/lib/` |
| API unit tests | next to the file, `*.spec.ts` |
| API end-to-end tests | `apps/api/test/*.e2e-spec.ts` |
| UI tests | next to the file, `*.test.ts(x)` |

Run one app: `pnpm --filter @whitebank/api dev`, `pnpm --filter @whitebank/backoffice dev`.
OpenSpec CLI is a dev dependency: run it as `pnpm exec openspec ...`.

## Working process

1. Read the spec and the module's code.
2. Explore (`/openspec-explore`), then propose (`/openspec-propose`).
   Ask about anything ambiguous; record answers in `docs/assumptions.md`.
3. Verify the proposal with the `proposal-verifier` agent. No code until it says APPROVE.
4. Implement strictly per tasks.md (`/openspec-apply-change`): interfaces first,
   then implementation, then tests. No drive-by refactors.
5. Every Scenario gets a test whose name starts with its AC ID,
   e.g. `B4: repeated booking returns the same loan account`.
6. Docs change in the same commit as the behavior they describe.
7. `/spec-review`, manual test, `/lending-code-review`, repeated until each is
   clean. Reviews run in a fresh session, not the one that wrote the code.
8. Archive (`/openspec-archive-change`) and check what changed in `openspec/specs/`.
9. End of session: tasks ticked, `pnpm build && pnpm test` green, commit, one
   line in `docs/ai-evidence-log.md`.

## Non-negotiables

Access and segregation of duties
1. Every permission, role check, authority limit and business rule is enforced
   in the API. The UI may hide a button, but it is never the control.
2. Deny by default: an endpoint with no declared roles is rejected by a global
   guard. Nobody acts on a case outside their role.
3. Maker-checker: the user who prepared a consequential action (override,
   booking) can never approve it. Compare stored user IDs on the server.
4. The acting user comes from the authenticated session, never from the
   request body or a query string.

Money
5. Money is integer centavos (or decimal.js), never a JavaScript float, in code,
   database and API. The rounding rule lives in one place and is documented;
   a schedule's total equals principal plus interest to the centavo.

Decisions
6. Knockout rules run before any score, and a score can never override a knockout.
7. No AI or LLM in the decision path. The scorecard is a deterministic,
   versioned formula.
8. Every decision is stored append-only with its inputs snapshot, rule-set
   version, scorecard version, outcome and reason codes. Re-running on the
   stored inputs gives the identical outcome.
9. A simulated provider failure (outage, timeout, bad reply) never auto-declines.
   The case goes to manual review with a reason code.

Consistency and duplicates
10. Status changes only through the case state machine. An illegal transition
    returns 409 and changes nothing.
11. Booking and disbursement are idempotent: an idempotency key plus a unique
    database constraint. A retry returns the original result, never a duplicate.
12. A state change, its activity-history entry and any records it creates are
    written in one database transaction. History is append-only: who, what,
    when, before and after.

Data and integrations
13. Synthetic data only. Never log secrets, tokens or personal data (names,
    birth dates, income, IDs). Log case IDs and request IDs instead.
14. Workflow and decision code depend only on port interfaces in
    `packages/contracts`, never on a simulator class. Every simulator has a
    switch that makes it fail on demand.
15. Errors are RFC 9457 problem details with a request ID. Never return stack
    traces or internal messages to the client.

Tests
16. Never skip, weaken or delete a test to make it pass. If a test is wrong,
    say so and explain the fix.

## Commits and PRs

- Commits: Conventional Commits, `type(scope): summary`,
  e.g. `feat(booking): reject duplicate booking requests`. The scope is
  required. Use a module name (`api`, `backoffice`, `contracts`, `auth`,
  `users`, `applicants`, `cases`, `decision`, `referrals`, `offers`,
  `booking`, `queues`, `simulators`, `database`), or one of `docs` (docs/
  only), `openspec` (change folders and specs), `ci` (workflows,
  `.gitleaks.toml`) and `workflow` (AGENTS.md, `.claude/`).
- PR title: `[<change-id>] <plain-language summary>`,
  e.g. `[add-booking] Book approved loans into the simulated core`.
- Agents never approve or merge. A human merges.

## Output requirements

End every task by stating: the specs relied on, the change folder, the tasks
done, test results, and any spec gaps found.
