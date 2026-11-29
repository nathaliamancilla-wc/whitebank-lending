# Design: add-security-checks

## Context

`.github/workflows/ci.yml` has one job, `verify`, with
`permissions: contents: read`. The repository is private on a free GitHub
plan: branch protection and CodeQL are unavailable. gitleaks and Semgrep are
not installed locally, so the PR's CI run is their first run.

## Decisions

### D1. One extra job in the existing workflow

A `security` job sits in `ci.yml` beside `verify`, with the same triggers
and `permissions: contents: read`. It runs in parallel and does not need
Postgres. A separate workflow file would duplicate triggers and concurrency
for no gain.

### D2. Dependency audit

- **Step "Audit shipped dependencies"**:
  `pnpm audit --prod --audit-level=high`. It fails the job.
- **Step "Audit all dependencies (report only)"**: `pnpm audit` with
  `continue-on-error: true`, so development tooling advisories stay visible
  in the log (A-70).
- No install is needed: `pnpm audit` reads the lockfile. The job only sets
  up pnpm and Node, as `verify` does.

### D3. Secret scan

- The gitleaks CLI in the version-tagged `zricethezav/gitleaks:v8.30.1` container
  runs `gitleaks git --redact --verbose --config /repo/.gitleaks.toml /repo`
  on a `fetch-depth: 0` checkout. That scans every commit in the history,
  needs no API token or licence, and stays within `contents: read`.
- The container runs as the runner's user (`--user "$(id -u):$(id -g)"`), so
  git trusts the mounted repository. Matches are redacted in the log
  (non-negotiable 13).
- Alternative rejected (verifier run 1): `gitleaks/gitleaks-action@v2`.
  - On `pull_request` it scans only the PR's own commits, and on `push` only
    the pushed range. A full scan needs a `schedule` or `workflow_dispatch`
    trigger.
  - It lists PR commits and posts comments, which need `pull-requests`
    permissions this workflow does not grant.
- `.gitleaks.toml` uses `[extend] useDefault = true` and adds an
  `[[allowlists]]` entry of anchored (`^…$`) regexes for the known test-only values:
  `test-only-session-secret-0123456789abcdef`, `demo-password-for-tests`,
  `demo-password-change-me`, and the fake tokens in tests, for example
  `eyJtoken.payload.sig`. Each value has a comment saying why.
- No path is allowlisted wholesale.

### D4. Static analysis

- A job step runs `semgrep scan` in the `semgrep/semgrep:1.185.0` container
  (version-tagged, not digest-pinned; released 2026-11-10):
  - rule sets: `--config p/typescript --config p/javascript
    --config p/nodejsscan --config p/react`. `p/secrets` is left out: its
    output prints the matched line, and gitleaks already covers secrets with
    redaction. For the same reason the two `p/nodejsscan` hardcoded-secret
    rules (`…hardcoded_secrets.node_secret`, `…node_password`) are excluded
    (review round; their first-run findings were test-only values);
  - Semgrep's default `.semgrepignore` skips test directories, so
    `apps/api/test/` (e2e tests) is not scanned. That is accepted: it is test
    code;
  - `--metrics=off --severity ERROR --error`;
  - scope: `apps packages`, excluding build output and `node_modules`.
- Only ERROR-severity rules fail the job.
- WARNING findings are not shown in this run. They can be reviewed later by
  running without `--severity`.
- A false positive gets a `// nosemgrep: <rule-id>` comment with the reason
  on the line. The one rule-level exclusion is the hardcoded-secret pair
  above, for the redaction reason.

### D5. Docs

- README: a short "Checks" section listing the two jobs, and noting that
  checks are advisory on this plan.
- AGENTS.md "Where to edit": a row for "CI checks and the secret-scan
  allowlist: `.github/workflows/ci.yml`, `.gitleaks.toml`".
- `docs/assumptions.md`: A-70.

## Risks / Trade-offs

- **[A scanner flags existing code on its first run.]** Each finding gets
  triaged in this change: a real problem is fixed, and a false positive is
  suppressed with its reason. The PR records what was found.
- **[Rule sets change upstream.]** `p/...` rule sets are fetched at run time,
  so results can change without a code change. The container is pinned,
  which bounds engine changes. This is accepted for a free setup.
- **[Advisory only.]** Without branch protection a red job does not block a
  merge. This is documented.
