# Verification: add-security-checks

## First CI run on PR #8 (run 46222268931)

The PR branches from `main` with PRs #1–#7 merged, so this first run checks
all of their code and history.

- **Audit shipped dependencies**: passed. 2 moderate advisories (`glob` and
  `minimatch` under `typeorm`), below the high threshold (A-70).
- **Audit all dependencies (report only)**: reports the dev-tool advisories,
  including `tinypool` critical (known issue, A-70).
- **Secret scan (gitleaks v8.30.1)**: 60 commits scanned, "no leaks found".
- **Semgrep 1.185.0**: 92 rules on 290 tracked files, 3 ERROR findings. All
  three are false positives in unit tests:
  - `ajinabraham.njsscan.generic.hardcoded_secrets.node_secret` at
    `apps/api/src/auth/session.service.spec.ts` and
    `apps/api/src/common/auth/throttle-trackers.spec.ts`: the fixed signing
    key `unit-test-session-secret-…` for that unit test. Real keys come from
    `SESSION_SECRET`.
  - `ajinabraham.njsscan.generic.hardcoded_secrets.node_password` at
    `apps/api/src/common/body-array.spec.ts`: `let passed = 'not called'`,
    flagged only because the variable name starts with "pass".

  Each is suppressed on its own line with `// nosemgrep: <rule-id>` and a
  comment giving the reason (design D4). No rule is turned off, and no app
  code had a finding.

## Second run (run 46222559927)

`security` and `verify` both pass. `pnpm build && pnpm test` green locally
(API 111 unit and 242 e2e, console 174).

## Review round (fresh subagent)

No blocking findings. Four non-blocking items, all applied:

- Semgrep's two `p/nodejsscan` hardcoded-secret rules are excluded. Semgrep
  prints matched lines, and gitleaks covers secrets with redaction. The three
  `nosemgrep` comments were removed, so the test files are unchanged from
  `main`.
- The gitleaks allowlist regexes are anchored (`^…$`).
- "Pinned" is reworded to "version-tagged" in the design, the README and the
  workflow comment.
- Doc fixes: `[[allowlists]]` in D3; the proposal's "no change to tests";
  D4 notes that `.semgrepignore` skips `apps/api/test/`.

## CI flake fixed (run 46223029015)

`verify` failed on a commit that changed only CI config and docs:
`referral-approval.e2e-spec.ts` "approval and decline" timed out in its
`beforeAll`. That hook resets the database and runs five parallel bcrypt
sign-ins; add-simulator-admin (PR #7) added the fifth, Test Admin. On a slow
runner it passed Jest's 5 s hook default. The three setup hooks widened in
PR #7 (`referral-approval`, `cases-read`, `loan-booking`) get a 15 s hook
timeout, the value other slow steps in these files already use. No assertion
changed (non-negotiable 16).
