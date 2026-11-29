# WhiteBank Lending

MVP staff web console that takes a personal loan from application, through an
automated credit decision and referral review, to booking in a simulated core
bank. Web only. Synthetic data only.

Agent and contributor guide: [AGENTS.md](AGENTS.md). Specs: `openspec/specs/`.

## Run locally

Prerequisites: Node 26 (`.nvmrc`), pnpm 9, and PostgreSQL 16.

1. Start PostgreSQL. Either:
   - Docker: `docker compose up -d`. This creates the `whitebank_lending` and
     `whitebank_lending_test` databases. If you already have a `pgdata` volume
     from before the test database was added, recreate it with
     `docker compose down -v` and then `docker compose up -d` (this deletes local
     data; `pnpm db:reset` puts the seed back).
   - Homebrew: `brew install postgresql@16 && brew services start postgresql@16`,
     then create the same user and databases (`postgresql@16` is keg-only, so
     put its tools on your PATH first):
     ```sh
     export PATH="$(brew --prefix postgresql@16)/bin:$PATH"
     psql -d postgres -c "CREATE ROLE whitebank WITH LOGIN PASSWORD 'whitebank' CREATEDB;"
     createdb -O whitebank whitebank_lending
     createdb -O whitebank whitebank_lending_test
     ```
2. Configure: `cp .env.example .env`, then set `SESSION_SECRET` to a random
   string of at least 32 characters
   (`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`).
3. Install and build: `pnpm install && pnpm build`
4. Create and seed the database: `pnpm db:reset`. This drops every table,
   runs the migrations and seeds the six demo staff users (docs/domain.md §2)
   with the `DEMO_PASSWORD` from `.env`, plus the six synthetic applicants
   (docs/domain.md §4) that loan officers pick on the "New application" form.
   Run it again any time to start clean.
5. Run the apps:
   - API: `pnpm --filter @whitebank/api dev` (http://localhost:4000)
   - Console: `pnpm --filter @whitebank/backoffice dev` (http://localhost:3000)

Tests: `pnpm test`. The API's end-to-end tests need PostgreSQL running and use
the `whitebank_lending_test` database, which they reset themselves. If
PostgreSQL is not reachable they stop with "start PostgreSQL: docker compose up -d".

Other database commands (from `apps/api`, or with `pnpm --filter @whitebank/api`):
`db:migrate` (apply pending migrations), `db:revert` (undo the last one),
`db:seed` (upsert the demo users and applicants without dropping anything).

Simulated providers: every external system (credit bureau, KYC/AML, core
banking, e-signature, disbursement) is a simulator. The testing account
(`test.admin`, listed with the demo accounts) can make one fail from the
console's "Simulator controls" page; staff roles cannot (A-65) (outage, timeout or
malformed reply): a failed check refers a case instead of declining it, and a
failed booking or disbursement goes to the bookings queue's "Exceptions" with a
retry that reuses the same key. On a write, `timeout` and `malformed` still do
the work and lose the reply (assumption A-34), so a retry shows that exactly one
account is created. Modes and the simulators' memory of keys reset when the API
restarts. `SIMULATOR_TIMEOUT_MS` (default 3000) is how long the API waits for a
provider.

Booking walk-through (flow F1): Paolo Tan submits Maria Santos, ₱150,000 for 24
months (auto-approved), opens the case and records the "Simulated borrower
action" (accept and e-sign). Marco Bautista ticks the pre-booking checklist and
prepares the booking; Ella Reyes approves it, which books the loan in the
simulated core (account and schedule) and disburses it. The maker can never
approve their own booking.

Referral walk-through (flow F2): Paolo Tan submits Joel Reyes, ₱200,000 for 36
months (referred: score 612, grade C, thin file), opens it from his referrals
queue and recommends a counter-offer of ₱120,000 for 36 months with the reason
"Thin file: reduce exposure" and a rationale. Rina Aquino approves it from her
approvals queue; the offer is ₱120,000 at 1.6% per month (interest ₱69,120.00).
Paolo records the borrower's acceptance and signature, then Marco prepares and
Ella approves the booking: 35 installments of ₱5,253.33 and a last one of
₱5,253.45, ₱189,120.00 in total. To see the authority limit, submit Maria
Santos for ₱400,000 / 24 months: Jose Santos (₱200,000) sees it flagged with no
Approve button, and the API refuses him with 403; Rina can approve it.

After pulling a change that adds a migration, run `pnpm db:migrate` (or
`pnpm db:reset`).

## Checks

CI (`.github/workflows/ci.yml`) runs two jobs on every pull request and push
to `main`:

- `verify`: install, build, typecheck, lint and every test (unit and e2e
  against Postgres 16).
- `security`: a dependency audit that fails on high or critical advisories in
  shipped dependencies (development tooling is reported only, A-70); a
  gitleaks scan of every commit in the history for committed secrets, with
  matches redacted (allowlist of test-only values in `.gitleaks.toml`); and
  Semgrep's open-source TypeScript, JavaScript, Node.js and React rules, where
  error-level findings fail (secrets are left to gitleaks, which redacts).
  Tools are version-tagged, not digest-pinned.

The repository is private on a free plan, so GitHub cannot make these checks
required: a red check means "do not merge" by convention. Turn on Dependabot
alerts under Settings → Code security to hear about new advisories.
