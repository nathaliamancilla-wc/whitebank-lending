# Proposal: add-security-checks

## Why

CI runs build, typecheck, lint and tests, but nothing looks for security
problems. Security has been checked by hand: the `lending-code-review`
checklist, and reviewers probing the running API. A vulnerable dependency, a
committed secret or a common injection pattern would only be caught if a
reviewer happened to look. Nathalia chose to add free automated checks
(2026-11-29).

## What Changes

- A new `security` job in `.github/workflows/ci.yml`, running beside
  `verify` on every pull request and push to `main`:
  1. **Dependency audit**:
     - `pnpm audit --prod --audit-level=high` fails the job on any high or
       critical advisory in a shipped dependency;
     - a full audit including development tools runs as a report only
       (A-70).
  2. **Secret scan**: the gitleaks CLI (pinned container) over every commit
     of a full-depth checkout, with matches redacted. `.gitleaks.toml`
     extends the default rules and allowlists only the known test-only values
     (the CI session secret and the demo passwords in `.env.example`, CI and
     tests).
  3. **Static analysis**: Semgrep open-source rules (TypeScript, JavaScript,
     Node.js, React) with metrics off. Error-level findings fail the job.
     Secrets are left to gitleaks, which redacts; Semgrep would print the
     matched line, so its secret rule set and its two hardcoded-secret rules
     are left out.
- Docs:
  - README "Checks" section;
  - AGENTS.md "Where to edit" (CI and the gitleaks allowlist);
  - assumptions A-70.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None: no product behaviour changes (`skip_specs: true`).

## Impact

- **Files**: `.github/workflows/ci.yml` and a new `.gitleaks.toml`. If a scan
  finds something real, the code is fixed; a false positive gets a
  `nosemgrep` comment or a gitleaks allowlist entry, each with its reason.
- **No change** to `apps/`, `packages/`, migrations or tests. The first run's
  three findings were test-only values, matched by Semgrep's hardcoded-secret
  rules. Those rules are excluded, since gitleaks covers secrets with
  redaction.
- **Branch protection** cannot make the job required: the repository is
  private on a free plan, so GitHub refuses it. Checks stay advisory, and a
  red check is a "do not merge" by convention.
- **Dependabot alerts** are a repository setting that Nathalia turns on
  herself (Settings, Code security). It is not part of this change.

## Out of scope

- Upgrading vitest 3 to 5 to clear the `tinypool` critical advisories in
  development tooling. It is a known issue for after the deadline (A-70,
  Nathalia).
- CodeQL: not available for free private repositories.
- DAST or penetration testing: the manual API probing in each review round
  stays.

## Assumptions (recorded in docs/assumptions.md)

- **A-70** (Nathalia): CI fails on high or critical advisories in
  production dependencies only. Development tooling advisories are reported
  but do not fail CI. The `tinypool` critical advisories under vitest 3.2.7
  are a known issue, fixed by a vitest upgrade after the deadline.
