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
banking) is a simulator. Any signed-in user can make one fail from the
console's "Simulator controls" page (outage, timeout or malformed reply) to
show that a failure refers a case instead of declining it. Modes reset when the
API restarts. `SIMULATOR_TIMEOUT_MS` (default 3000) is how long a decision waits
for a provider.
