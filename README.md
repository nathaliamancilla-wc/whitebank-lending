# WhiteBank Lending

MVP staff web console that takes a personal loan from application, through an
automated credit decision and referral review, to booking in a simulated core
bank. Web only. Synthetic data only.

Agent and contributor guide: [AGENTS.md](AGENTS.md). Specs: `openspec/specs/`.

## Design and evidence

| Document | What it holds |
|---|---|
| [docs/domain.md](docs/domain.md) | Roles and seeded users, product limits, scorecard, decision bands, states, money rule, failure behaviour, deferrals (§11) |
| [docs/adr/](docs/adr/) | Binding decisions with numbered rules: money (001), auth (002), idempotent booking (003), reproducible decisions (004), simulators behind ports (005), reference-stack deviations (006) |
| [docs/assumptions.md](docs/assumptions.md) | Where the brief is silent, what we assumed, and who decided |
| [docs/acceptance-criteria.md](docs/acceptance-criteria.md) | AC IDs (R1, A1, D1, V1, B1, X1, U1...). Every test name starts with one |
| [openspec/specs/](openspec/specs/) | Behaviour specs (GIVEN/WHEN/THEN); archived changes in `openspec/changes/archive/` |
| [docs/ai-evidence-log.md](docs/ai-evidence-log.md) | One row per session: the task, the AI output, and how it was verified |

## Demo accounts

All seven share the `DEMO_PASSWORD` from `.env`; the sign-in page lists them,
and choosing one fills in its username and the demo password (A-81).
Usernames are `first.last` in lower case.

| Username | Role | Can do |
|---|---|---|
| `paolo.tan` | Loan officer | Submits applications, recommends on his referred cases, records the simulated borrower's answer |
| `andrea.lim` | Loan officer | The same, on her own cases (shows officers see only their own) |
| `rina.aquino` | Approver | Approves up to ₱1,000,000, grades A–C; declines any |
| `jose.santos` | Approver | Approves up to ₱200,000, grades A–C (shows the authority block); declines any |
| `marco.bautista` | Loan operations | Prepares bookings (maker) and checks others' bookings |
| `ella.reyes` | Loan operations | Checks bookings (checker) and prepares her own |
| `test.admin` | Testing account (not staff) | Switches simulator faults on "Simulator controls"; reads every case and the cross-case "Audit log"; takes no case action |

Each staff user has a bell beside their name: the cases waiting for them in
their role's queue, linking straight to where they act. A booking you prepared
is not listed for you to check (maker-checker).

The nine synthetic applicants (Maria Santos, Joel Reyes, Ramon Cruz, Lito
Garcia, Bea Flores, Nico Ramos, and Kyla Mendoza, Paul Villanueva and Ana
Dizon either side of the age-21 knockout) and the outcome each one produces
are in [docs/domain.md §4](docs/domain.md).

## Run locally

Prerequisites: Node 26 (`.nvmrc`; any Node 22 or later meets `engines`, but 26
is what CI tests, ADR-006 R4), pnpm 9, and PostgreSQL 16.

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
   runs the migrations and seeds the six demo staff users and the `test.admin`
   testing account (docs/domain.md §2) with the `DEMO_PASSWORD` from `.env`,
   plus the six synthetic applicants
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

## How duplicates are prevented

A loan can never be booked or disbursed twice (ADR-003):

- **Server-side keys.** Booking uses the key `book-<caseId>` and
  disbursement `disburse-<caseId>`. Every retry, from any user or tab, sends
  the same key, and the simulated core and disbursement service return the
  original result for a key they have seen.
- **Unique constraints.** `loan_account` and `disbursement` are unique per
  case and per key, so a second row cannot be written even by a bug.
- **Row lock.** Approve and retry lock the case row and re-check its status,
  so two requests at once run one after the other and the second sees the
  result.
- **Retries return the original.** A repeated approve or retry on a booked or
  disbursed case answers 200 with the existing account and disbursement.

Tests: B4 and X2 in `apps/api/test/loan-booking.e2e-spec.ts` (repeated and
concurrent approvals, a core timeout that did the work and lost the reply,
then a retry), and the database checks in `append-only.e2e-spec.ts`.

## Known limitations

- **One API instance.** Simulator fault modes and the simulators' memory of
  idempotency keys live in process memory and reset when the API restarts. A
  retry after a restart could book twice in the simulated core; lending's own
  unique constraints still refuse a second account or disbursement row.
- **Redeploys overlap briefly.** The new API container starts with faults
  off and an empty simulator key memory (see Deployment).
- **One database, no distributed lock.** Concurrency safety relies on
  Postgres row locks (ADR-003 R4), and a provider call is made while the case
  row is locked (bounded by `SIMULATOR_TIMEOUT_MS`, default 3 s).
- **Offer figures come from lending's money module,** standing in for the
  core's quote API (ADR-001 R8). The schedule comes from the simulated core
  and is stored as a snapshot.
- **Add-on (flat) interest only.** No fees, effective interest rate,
  disclosure statement or business-day calendar (domain §11).
- **Declared income is trusted.** No income verification, statement analysis
  or request for more information (A-07).
- **Auto-decided cases can't be overridden** (A-09), and an above-authority
  approval is blocked, not escalated (A-73).
- **Demo access.** One shared demo password, shown on the sign-in page.
  Sessions last one hour. No MFA, SSO or user administration (domain §11).
- **Reason labels are for staff.** No borrower-safe wording (A-75).
- Everything else the PRD has that this slice does not is listed with a
  reason in [docs/domain.md §11](docs/domain.md).

## Deployment

The challenge's dev environment is Vercel (A-78). The console runs on Vercel.
The API and PostgreSQL run on Railway, so the API is one always-on instance,
which the in-memory simulator state needs (Known limitations). The console's
`/api/*` rewrite proxies to the API, so the browser only talks to the Vercel
origin.

- **API (Railway; settings on the service, mirrored in `railway.json`):**
  - build: `pnpm turbo run build --filter=@whitebank/api`;
  - before each release: `migrate`, then `seed` (an upsert, safe on every
    deploy; never `reset`);
  - start: `NODE_ENV=production node apps/api/dist/main.js`;
  - health check: `/health`;
  - one replica.

  It listens on `API_PORT`, else the `PORT` the host sets, else 4000.
  Variables:
  - `DATABASE_URL` (the Railway Postgres reference);
  - a new random `SESSION_SECRET` (32 or more characters);
  - `DEMO_PASSWORD`;
  - `COOKIE_SECURE=true`.

  Leave `ENABLE_API_DOCS` unset. Don't set `NODE_ENV` as a variable: during
  the install, pnpm would skip the build tools.
- **Console (Vercel):**
  - root directory `apps/backoffice`;
  - `API_URL`, the API's public Railway URL, set before the build because the
    rewrite is fixed at build time;
  - the same `DEMO_PASSWORD`.
- **Redeploys:** pushes to `main` redeploy the console. Redeploy the API with
  `railway up --service api`. During a Railway redeploy the
  old and new API containers briefly overlap. The new one starts with
  simulator faults off and an empty key memory, so don't redeploy just before
  an outage or retry demo. Lending's unique constraints still stop a double
  booking.
- **Deploy order:** the console deploys on every merge to `main`, but the API
  deploys only when someone runs `railway up`. Before merging a PR whose
  console reads new API fields:
  1. run `railway up --service api` from the PR branch;
  2. check that the new routes or fields answer;
  3. merge.

  API changes stay additive, so the console that is still live keeps working.
  The console also tolerates the newest fields being missing, by showing less
  rather than failing (A-80). Every change that adds API fields adds an "older
  API" console test, like `U2: a case from an older API still shows its
  decision`. On 30 Nov 2026, merging before the API deploy crashed every case
  page for about three minutes.

**Live (2026-11-29):**
- Console: https://whitebank-lending.vercel.app. Sign in with any demo account
  above; the password is shown on the sign-in page.
- API (behind the console's proxy): https://api-production-392cb8e3.up.railway.app
  (`/health` is public; Swagger is off).

How it is deployed today:
- **Railway API:**
  - The service's build, start, pre-deploy, health check and replica
    settings are stored on the service itself (Railway deprecates
    `railway.json` from 2026-12-01; the file mirrors them).
  - Code is uploaded with `railway up --service api` from a checkout, because
    Railway's GitHub app has no access to this private repository. Installing
    it would let pushes to `main` redeploy.
- **Vercel console:** builds from `main` on every push.

## Checks

CI (`.github/workflows/ci.yml`) runs on every pull request and push to
`main`:

- `changes`: on a pull request, lists the changed files (renames as both
  sides). If every one is under `docs/`, `openspec/` or `.claude/`, or is
  Markdown, `verify` is skipped (A-77, ADR-006 R5). Pushes to `main` always
  run `verify`.
- `verify`: install, build, typecheck, lint and every test (unit and e2e
  against Postgres 16).
- `security` (always runs, even on docs-only pull requests): a dependency
  audit that fails on high or critical advisories in shipped dependencies
  (development tooling is reported only, A-70); a
  gitleaks scan of every commit in the history for committed secrets, with
  matches redacted (allowlist of test-only values in `.gitleaks.toml`); and
  Semgrep's open-source TypeScript, JavaScript, Node.js and React rules, where
  error-level findings fail (secrets are left to gitleaks, which redacts).
  Tools are version-tagged, not digest-pinned.

The repository is private on a free plan, so GitHub cannot make these checks
required: a red check means "do not merge" by convention. Turn on Dependabot
alerts under Settings → Code security to hear about new advisories.
