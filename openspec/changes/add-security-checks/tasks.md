# Tasks: add-security-checks

## 1. CI job

- [x] 1.1 Add the `security` job to `.github/workflows/ci.yml` (design D1–D4):
  checkout with full history, pnpm and Node as in `verify`, the two audit
  steps, the gitleaks CLI and Semgrep, each in a pinned container.
- [x] 1.2 Add `.gitleaks.toml` (default rules plus the test-only allowlist,
  each entry with its reason).

  Verify: `pnpm audit --prod --audit-level=high` exits 0 locally; the YAML
  parses.

## 2. First run and triage

- [ ] 2.1 Push the branch and open the PR; read the `security` job's results.
- [ ] 2.2 Fix every real finding in code. Suppress each false positive on its
  line or in the allowlist, with its reason. Record the triage in
  `verification.md`.

  Verify: the `security` and `verify` jobs are both green on the PR.

## 3. Docs and evidence

- [x] 3.1 README "Checks" section, the AGENTS.md "Where to edit" row, A-70.
- [ ] 3.2 `pnpm build && pnpm test` green locally (nothing in the apps should
  change); one line in `docs/ai-evidence-log.md`.

## Workflow follow-up

- `/spec-review` (tasks and proposal only, since specs are skipped) and
  `/lending-code-review`, then archive (no spec sync).
- PR `[add-security-checks] Add dependency audit, secret scan and static
  analysis to CI`.
