<a id="readme-top"></a>

<!-- PROJECT SHIELDS -->
[![Node][node-shield]][node-url]
[![pnpm][pnpm-shield]][pnpm-url]
[![PostgreSQL][postgres-shield]][postgres-url]
[![Synthetic data only][data-shield]](docs/domain.md)

<!-- PROJECT LOGO -->
<br />
<div align="center">
  <a href="https://github.com/nathaliamancilla-wc/whitebank-lending">
    <img src="docs/images/logo.svg" alt="WhiteBank Lending logo" width="88" height="88">
  </a>

<h3 align="center">WhiteBank Lending</h3>

  <p align="center">
    A staff web console that takes a personal loan from application, through an automated credit decision and human review, to a booked and paid-out loan in a simulated core bank.
    <br />
    <a href="docs/domain.md"><strong>Explore the docs »</strong></a>
    <br />
    <br />
    <a href="https://whitebank-lending.vercel.app"><strong>Live app</strong></a>
    &middot;
    <a href="https://drive.google.com/file/d/1oJh9dPWX6eWf47niVcokF51Edz7enbZX/view?usp=sharing"><strong>Demo video</strong></a>
    <br />
    <a href="https://github.com/nathaliamancilla-wc/whitebank-lending/issues/new?labels=bug">Report bug</a>
    &middot;
    <a href="https://github.com/nathaliamancilla-wc/whitebank-lending/issues/new?labels=enhancement">Request feature</a>
  </p>
</div>

<!-- TABLE OF CONTENTS -->
<details>
  <summary>Table of contents</summary>
  <ol>
    <li>
      <a href="#about-the-project">About the project</a>
      <ul>
        <li><a href="#the-loan-journey-in-plain-words">The loan journey in plain words</a></li>
        <li><a href="#key-features">Key features</a></li>
        <li><a href="#built-with">Built with</a></li>
        <li><a href="#architecture">Architecture</a></li>
      </ul>
    </li>
    <li>
      <a href="#getting-started">Getting started</a>
      <ul>
        <li><a href="#try-it-online">Try it online</a></li>
        <li><a href="#prerequisites">Prerequisites</a></li>
        <li><a href="#installation">Installation</a></li>
        <li><a href="#running-tests">Running tests</a></li>
      </ul>
    </li>
    <li>
      <a href="#usage">Usage</a>
      <ul>
        <li><a href="#demo-accounts">Demo accounts</a></li>
        <li><a href="#walk-through-1-an-auto-approved-loan-flow-f1">Walk-through 1: an auto-approved loan</a></li>
        <li><a href="#walk-through-2-a-referred-loan-with-a-counter-offer-flow-f2">Walk-through 2: a referred loan</a></li>
        <li><a href="#simulating-failures">Simulating failures</a></li>
        <li><a href="#screenshots">Screenshots</a></li>
      </ul>
    </li>
    <li>
      <a href="#how-it-works">How it works</a>
      <ul>
        <li><a href="#credit-decisions">Credit decisions</a></li>
        <li><a href="#money">Money</a></li>
        <li><a href="#how-duplicates-are-prevented">How duplicates are prevented</a></li>
        <li><a href="#access-control">Access control</a></li>
        <li><a href="#project-structure">Project structure</a></li>
        <li><a href="#design-and-evidence">Design and evidence</a></li>
      </ul>
    </li>
    <li><a href="#deployment">Deployment</a></li>
    <li><a href="#checks">Checks</a></li>
    <li><a href="#roadmap">Roadmap</a></li>
    <li><a href="#contributing">Contributing</a></li>
    <li><a href="#license">License</a></li>
    <li><a href="#contact">Contact</a></li>
    <li><a href="#acknowledgments">Acknowledgments</a></li>
  </ol>
</details>



<!-- ABOUT THE PROJECT -->
## About the project

[![Lending Ops console: a loan officer's referred cases][product-screenshot]](https://whitebank-lending.vercel.app)

WhiteBank Lending (shown in the app as **Lending Ops**) is the MVP of a bank's
back-office lending console. Bank staff use it to process **personal loans**
from start to finish. It is web only, and every applicant, credit report and
bank system in it is **synthetic**: no real person or real bank is involved.

### The loan journey in plain words

```mermaid
flowchart LR
  A[Application] --> B{Automated<br/>decision}
  B -- clear yes --> E[Offer and<br/>e-signature]
  B -- clear no --> X[Declined]
  B -- unsure --> C[Officer<br/>recommends]
  C --> D{Approver<br/>decides}
  D -- approve --> E
  D -- decline --> X
  E --> F[Booking<br/>prepared]
  F --> G[Booking checked<br/>by a 2nd person]
  G --> H[Loan booked<br/>and paid out]
```

1. **Application.** A loan officer enters a loan request for a customer: how
   much (₱20,000 to ₱500,000), for how long (6 to 36 months) and their monthly
   income.
2. **Automated decision.** The system checks the (simulated) credit bureau,
   anti-money-laundering screening and the customer's banking history. Hard
   rules come first (for example, a sanctions match is always a no), then a
   credit score. The result is **approve**, **decline** or **refer to a
   person**, always with plain-language reasons.
3. **Referral review.** For an unsure case, the loan officer recommends
   approve, a smaller counter-offer, or decline. An **approver** makes the
   final call, but only within their own approval limit.
4. **Offer and signature.** The borrower's answer (accept and e-sign, or
   decline) is simulated with a staff-side button.
5. **Booking and payout.** One loan operations user prepares the booking and a
   **different** one checks it (the "maker-checker" rule). The loan is then
   created in the simulated core bank with its repayment schedule, and the
   money is paid out.

<details>
  <summary>A few lending words, explained</summary>

| Word | Meaning here |
|---|---|
| Referral | The automated decision could not settle the case, so a person reviews it |
| Knockout | A hard rule that declines a case before any score is calculated (age, sanctions, current default, debt-to-income above 60%) |
| Scorecard | A fixed formula that turns the applicant's data into a credit score and grade (A to E). No AI is involved |
| Debt-to-income (DTI) | Monthly debt payments, including the new loan, divided by monthly income |
| Counter-offer | Offering a smaller amount or a different length than the customer asked for |
| Approval authority | The largest amount, and the grades, an approver is allowed to approve |
| Maker-checker | The person who prepares an important action can never be the one who approves it |
| Booking | Creating the loan account and its repayment schedule in the core banking system |
| Disbursement | Paying the loan money out to the borrower |
| Add-on interest | Interest worked out on the original amount for the whole term, then spread evenly across the instalments |
| Idempotency key | A fixed ID sent with a request so that sending it twice still has its effect only once |

</details>

### Key features

- **Explainable automated decisions.** Every outcome shows the score, grade,
  each rule's result, what each provider answered, and the reasons. A replay
  check proves that re-running the stored inputs gives the same result.
- **Role-based work queues.** Each role signs in to its own queue: referrals
  for loan officers, approvals for approvers, bookings for loan operations. A
  bell in the top bar lists the cases waiting for you.
- **Approval limits and segregation of duties,** enforced by the API, not
  just hidden in the UI.
- **Exact money.** Amounts are stored as whole centavos; a schedule always
  adds up to principal plus interest to the centavo.
- **No double bookings.** Booking and payout are safe to retry or
  double-click.
- **Safe failure handling.** If a simulated provider is down, the case goes to
  a person instead of being declined; a failed booking goes to an exceptions
  list with a retry.
- **Full audit trail.** Every change records who, what, when, and the status
  before and after. The testing account can read it across every case on the
  read-only "Audit log" page.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

### Built with

[![Next.js][next-shield]][next-url]
[![React][react-shield]][react-url]
[![Tailwind CSS][tailwind-shield]][tailwind-url]
[![NestJS][nest-shield]][nest-url]
[![TypeScript][ts-shield]][ts-url]
[![PostgreSQL][postgres-shield]][postgres-url]
[![TypeORM][typeorm-shield]][typeorm-url]
[![Turborepo][turbo-shield]][turbo-url]
[![Jest][jest-shield]][jest-url]
[![Vitest][vitest-shield]][vitest-url]

- **Console** (`apps/backoffice`): Next.js and React, Tailwind CSS, React Hook
  Form with Zod, Lucide icons. Tested with Vitest and Testing Library.
- **API** (`apps/api`): NestJS, TypeORM on PostgreSQL 16, signed session
  cookies. Tested with Jest and Supertest.
- **Contracts** (`packages/contracts`): the port interfaces every simulated
  external system implements.
- **Tooling**: pnpm workspaces, Turborepo, OpenSpec for specs and change
  proposals, GitHub Actions for CI.

### Architecture

```mermaid
flowchart LR
  user([Staff browser]) --> console["Console<br/>Next.js on Vercel"]
  console -- "/api/* proxy" --> api["API<br/>NestJS on Railway"]
  api --> db[(PostgreSQL 16)]
  api --> ports["Ports<br/>packages/contracts"]
  ports --> sims["Simulators<br/>bureau · KYC/AML · core banking<br/>e-signature · disbursement"]
```

The browser only talks to the console. The console forwards `/api/*` to the
API, which holds every rule and permission. The decision and booking code
depend only on the port interfaces, so a simulator could be swapped for a real
provider without touching the workflow (ADR-005).

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- GETTING STARTED -->
## Getting started

### Try it online

The fastest way to see the app is the live demo:
**https://whitebank-lending.vercel.app**. Open **Demo accounts** on the
sign-in page and pick one: it fills in the username and the shared demo
password. Then follow one of the [walk-throughs](#usage).

Prefer to watch first? See the [demo video](https://drive.google.com/file/d/1oJh9dPWX6eWf47niVcokF51Edz7enbZX/view?usp=sharing).

### Prerequisites

- **Node 26** (`.nvmrc`). Any Node 22 or later meets `engines`, but 26 is what
  CI tests (ADR-006 R4).
- **pnpm 9**: `corepack enable` or `npm install -g pnpm@9`
- **PostgreSQL 16**, through Docker or Homebrew (step 1 below)

### Installation

1. Clone the repository.
   ```sh
   git clone https://github.com/nathaliamancilla-wc/whitebank-lending.git
   cd whitebank-lending
   ```
2. Start PostgreSQL. Either:
   - **Docker:** `docker compose up -d`. This creates the `whitebank_lending`
     and `whitebank_lending_test` databases. If you already have a `pgdata`
     volume from before the test database was added, recreate it with
     `docker compose down -v` and then `docker compose up -d` (this deletes
     local data; `pnpm db:reset` puts the seed back).
   - **Homebrew:** `brew install postgresql@16 && brew services start postgresql@16`,
     then create the same user and databases (`postgresql@16` is keg-only, so
     put its tools on your PATH first):
     ```sh
     export PATH="$(brew --prefix postgresql@16)/bin:$PATH"
     psql -d postgres -c "CREATE ROLE whitebank WITH LOGIN PASSWORD 'whitebank' CREATEDB;"
     createdb -O whitebank whitebank_lending
     createdb -O whitebank whitebank_lending_test
     ```
3. Configure the environment, then set `SESSION_SECRET` in `.env` to a random
   string of at least 32 characters.
   ```sh
   cp .env.example .env
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```
4. Install and build.
   ```sh
   pnpm install && pnpm build
   ```
5. Create and seed the database. This drops every table, runs the migrations,
   and seeds the six demo staff users and the `test.admin` testing account
   ([docs/domain.md §2](docs/domain.md)) with the `DEMO_PASSWORD` from `.env`,
   plus the nine synthetic applicants ([§4](docs/domain.md)) that loan officers
   pick on the "New application" form. Run it again any time to start clean.
   ```sh
   pnpm db:reset
   ```
6. Run the apps in two terminals.
   ```sh
   pnpm --filter @whitebank/api dev          # API on http://localhost:4000
   pnpm --filter @whitebank/backoffice dev   # Console on http://localhost:3000
   ```
   Open http://localhost:3000 and sign in with a [demo account](#demo-accounts).

After pulling a change that adds a migration, run `pnpm db:migrate` (or
`pnpm db:reset`).

<details>
  <summary>Environment variables</summary>

| Variable | Used by | What it does |
|---|---|---|
| `API_PORT` | API | Port to listen on (else the host's `PORT`, else 4000) |
| `SESSION_SECRET` | API | Signs session tokens. At least 32 characters, or the API refuses to start |
| `COOKIE_SECURE` | API | The session cookie is Secure unless this is exactly `false` (local http only) |
| `ENABLE_API_DOCS` | API | Mounts Swagger at `/docs`. Local development only |
| `DATABASE_URL` | API | The app's database |
| `DATABASE_URL_TEST` | API tests | The e2e tests' database; the tests reset it themselves |
| `DEMO_PASSWORD` | API seed, console | The shared password for the seven demo accounts |
| `API_URL` | Console | Where the console's `/api/*` proxy sends requests |
| `SIMULATOR_TIMEOUT_MS` | API | How long the API waits for a simulated provider (default 3000) |

</details>

<details>
  <summary>Other database commands</summary>

From `apps/api`, or with `pnpm --filter @whitebank/api`:

- `db:migrate`: apply pending migrations
- `db:revert`: undo the last migration
- `db:seed`: upsert the demo users and applicants without dropping anything
- `db:reset`: drop everything, migrate and seed

</details>

### Running tests

```sh
pnpm test        # every unit, console and API end-to-end test
pnpm typecheck
pnpm lint
```

The API's end-to-end tests need PostgreSQL running and use the
`whitebank_lending_test` database, which they reset themselves. If PostgreSQL
is not reachable they stop with "start PostgreSQL: docker compose up -d".
Every test name starts with the acceptance-criteria ID it proves (for example
`B4: repeated booking returns the same loan account`), so you can trace any
requirement in [docs/acceptance-criteria.md](docs/acceptance-criteria.md) to
its test.

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- USAGE -->
## Usage

### Demo accounts

All seven share the `DEMO_PASSWORD` from `.env`. The sign-in page lists them,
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

### Walk-through 1: an auto-approved loan (flow F1)

1. Sign in as **Paolo Tan** and open **New application**. Submit **Maria
   Santos**, ₱150,000 for 24 months. The automated decision approves it
   (score 746, grade A).
2. Open the case and record the **Simulated borrower action**: accept and
   e-sign.
3. Sign in as **Marco Bautista**, tick the pre-booking checklist and prepare
   the booking.
4. Sign in as **Ella Reyes** and approve it. This books the loan in the
   simulated core (account and schedule) and disburses it. The maker can never
   approve their own booking.

### Walk-through 2: a referred loan with a counter-offer (flow F2)

1. As **Paolo Tan**, submit **Joel Reyes**, ₱200,000 for 36 months. It is
   referred: score 612, grade C, thin credit file.
2. Open it from the referrals queue and recommend a **counter-offer** of
   ₱120,000 for 36 months, with the reason "Thin file: reduce exposure" and a
   rationale.
3. As **Rina Aquino**, approve it from the approvals queue. The offer is
   ₱120,000 at 1.6% per month (interest ₱69,120.00), with an estimated
   monthly instalment; the core's schedule at booking is the one of record.
4. As Paolo, record the borrower's acceptance and signature. Then Marco
   prepares and Ella approves the booking: 35 instalments of ₱5,253.33 and a
   last one of ₱5,253.45, ₱189,120.00 in total.

**See the approval limit:** submit Maria Santos for ₱400,000 / 24 months.
Jose Santos (limit ₱200,000) sees it flagged with no Approve button, and the
API refuses him with 403. Rina can approve it.

### Simulating failures

Every external system (credit bureau, KYC/AML, core banking, e-signature,
disbursement) is a simulator. Signed in as `test.admin`, open **Simulator
controls** and set one to an outage, a timeout or a malformed reply. Staff
roles cannot do this (A-65).

- A failed check during the decision **refers** the case instead of declining
  it.
- A failed booking or disbursement goes to the bookings queue's
  **Exceptions** with a retry that reuses the same key.
- On a write, `timeout` and `malformed` still do the work and lose the reply
  (A-34), so a retry shows that exactly one account is created.

Fault modes and the simulators' memory of keys reset when the API restarts.
`SIMULATOR_TIMEOUT_MS` (default 3000) is how long the API waits for a
provider.

### Screenshots

| | |
|---|---|
| ![Sign-in page](docs/images/sign-in.png) **Sign in.** Pick a demo account to fill in the form. | ![New application form](docs/images/new-application.png) **New application.** The decision runs on submit. |
| ![Case page with the automated decision](docs/images/case-decision.png) **Decision.** Score, grade, rules, provider answers and reasons, with a replay check. | ![Approver's queue](docs/images/approver-queue.png) **Approvals.** Cases above the approver's limit are flagged. |
| ![Bookings queue](docs/images/bookings-queue.png) **Bookings.** Ready to prepare, awaiting a second person's check, and exceptions. | ![Booked loan with schedule](docs/images/case-booked.png) **Booked loan.** Offer, maker-checker booking, account and repayment schedule. |
| ![Simulator controls](docs/images/simulators.png) **Simulator controls.** Make a provider fail on demand. | ![Audit log](docs/images/audit-log.png) **Audit log.** Every action on every case: who, what, which case, when. |

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- HOW IT WORKS -->
## How it works

### Credit decisions

The decision engine is a pure, versioned function (rule set `v1`, scorecard
`v1`) with no AI in the path. In order:

1. **Knockouts** run first and a score can never override them: age 21 to 65,
   no sanctions or watchlist match, no current default, debt-to-income at most
   60%.
2. **Provider unavailable** (outage, timeout or bad reply): the case is
   **referred** with a reason code, never declined.
3. **Score below 600**: auto-decline, with the negative factors as reasons.
4. **Score 600 to 699, or any referral trigger** (for example a thin file, or
   an amount above the ₱300,000 auto-approval limit): refer.
5. **Otherwise**: auto-approve. Pricing is add-on interest per month by grade:
   A 1.2%, B 1.4%, C 1.6%.

Every decision is stored append-only with its inputs snapshot, versions,
outcome and reason codes, and re-running it on the stored inputs gives the
identical outcome (ADR-004). Full rules: [docs/domain.md §5](docs/domain.md).

### Money

Money is integer centavos everywhere: code, database (`bigint`) and API. All
rounding lives in one module, `apps/api/src/common/money.ts`: interest is
rounded half-up once per loan, and the last instalment absorbs the remainder,
so a schedule's total equals principal plus interest to the centavo (ADR-001).

### How duplicates are prevented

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

### Access control

- Every permission, role check and approval limit is enforced in the API. The
  console may hide a button, but it is never the control.
- Deny by default: a route with no declared roles is refused by a global
  guard.
- The acting user always comes from the signed session cookie, never from the
  request body.
- Maker-checker is checked on the server against stored user IDs, and backed
  by database constraints.
- Errors are RFC 9457 problem details with a request ID; no stack traces reach
  the client.
- Status changes only through the case state machine. An illegal transition
  returns 409 and changes nothing, and every change is written with its
  history entry in one transaction.

See [ADR-002](docs/adr/002-authentication-and-authorization.md) and the case
states in [docs/domain.md §9](docs/domain.md).

### Project structure

```text
whitebank-lending/
├── apps/
│   ├── api/                 NestJS API: one module per feature
│   │   ├── src/auth, users, applicants, cases, decision,
│   │   │   referrals, offers, booking, queues, audit, simulators
│   │   ├── src/common/      errors, request ID, auth guards, money.ts
│   │   ├── src/database/    migrations and seed
│   │   └── test/            end-to-end tests (*.e2e-spec.ts)
│   └── backoffice/          Next.js console
│       └── src/app, components/ui, components/shell, lib
├── packages/contracts/      port interfaces for external systems
├── openspec/                behaviour specs and change proposals
├── docs/                    domain rules, ADRs, assumptions, evidence
└── .github/workflows/       CI
```

[AGENTS.md](AGENTS.md) has the full "where to edit" map.

### Design and evidence

| Document | What it holds |
|---|---|
| [docs/domain.md](docs/domain.md) | Roles and seeded users, product limits, scorecard, decision bands, states, money rule, failure behaviour, deferrals (§11) |
| [docs/adr/](docs/adr/) | Binding decisions with numbered rules: money (001), auth (002), idempotent booking (003), reproducible decisions (004), simulators behind ports (005), reference-stack deviations (006) |
| [docs/assumptions.md](docs/assumptions.md) | Where the brief is silent, what we assumed, and who decided |
| [docs/acceptance-criteria.md](docs/acceptance-criteria.md) | AC IDs (R1, A1, D1, V1, B1, X1, U1...). Every test name starts with one |
| [docs/VERIFICATION.md](docs/VERIFICATION.md) | Each challenge requirement traced to its code, its test and a live check |
| [openspec/specs/](openspec/specs/) | Behaviour specs (GIVEN/WHEN/THEN); archived changes in `openspec/changes/archive/` |
| [docs/ai-evidence-log.md](docs/ai-evidence-log.md) | One row per session: the task, the AI output, and how it was verified |

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- DEPLOYMENT -->
## Deployment

The challenge's dev environment is Vercel (A-78). The console runs on Vercel.
The API and PostgreSQL run on Railway, so the API is one always-on instance,
which the in-memory simulator state needs (see [Roadmap](#roadmap)). The
console's `/api/*` rewrite proxies to the API, so the browser only talks to
the Vercel origin.

**Live (2026-11-29):**
- Console: https://whitebank-lending.vercel.app. Sign in with any demo account
  above; the password is shown on the sign-in page.
- API (behind the console's proxy): https://api-production-392cb8e3.up.railway.app
  (`/health` is public; Swagger is off).

<details>
  <summary>Service settings</summary>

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

How it is deployed today:
- **Railway API:**
  - The service's build, start, pre-deploy, health check and replica
    settings are stored on the service itself (Railway deprecates
    `railway.json` from 2026-12-01; the file mirrors them).
  - Code is uploaded with `railway up --service api` from a checkout, because
    Railway's GitHub app has no access to this private repository. Installing
    it would let pushes to `main` redeploy.
- **Vercel console:** builds from `main` on every push.

</details>

<details>
  <summary>Redeploys and deploy order</summary>

- **Redeploys:** pushes to `main` redeploy the console. Redeploy the API with
  `railway up --service api`. During a Railway redeploy the old and new API
  containers briefly overlap. The new one starts with simulator faults off and
  an empty key memory, so don't redeploy just before an outage or retry demo.
  Lending's unique constraints still stop a double booking.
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

</details>

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- CHECKS -->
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
  (development tooling is reported only, A-70); a gitleaks scan of every
  commit in the history for committed secrets, with matches redacted
  (allowlist of test-only values in `.gitleaks.toml`); and Semgrep's
  open-source TypeScript, JavaScript, Node.js and React rules, where
  error-level findings fail (secrets are left to gitleaks, which redacts).
  Tools are version-tagged, not digest-pinned.

The repository is private on a free plan, so GitHub cannot make these checks
required: a red check means "do not merge" by convention. Turn on Dependabot
alerts under Settings → Code security to hear about new advisories.

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- ROADMAP -->
## Roadmap

Built in this MVP:

- [x] Staff sign-in with seeded roles and role-based work queues
- [x] Loan application with product limits checked by the API
- [x] Automated, reproducible credit decision (knockouts, scorecard, reasons)
- [x] Referral review: officer recommendation, counter-offer, approval within authority
- [x] Offer and simulated borrower acceptance and e-signature
- [x] Maker-checker booking and disbursement into a simulated core, with safe retries
- [x] Simulator fault switches and an exceptions list
- [x] Per-case activity history and a cross-case audit log
- [x] A bell listing each user's waiting work
- [x] CI security checks and deployment

Known limitations:

- **One API instance.** Simulator fault modes and the simulators' memory of
  idempotency keys live in process memory and reset when the API restarts. A
  retry after a restart could book twice in the simulated core; lending's own
  unique constraints still refuse a second account or disbursement row.
- **Redeploys overlap briefly.** The new API container starts with faults
  off and an empty simulator key memory (see [Deployment](#deployment)).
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

Deferred, each with its reason, in [docs/domain.md §11](docs/domain.md):

- [ ] Borrower app, consent capture and borrower-safe decline wording
- [ ] Income verification, documents and OCR
- [ ] Fraud checks and more referral triggers
- [ ] Escalation of above-authority approvals and the approver's own counter-offer
- [ ] Fees, effective interest rate and disclosure statement
- [ ] Reconciliation report between lending and the core
- [ ] SSO, MFA and staff user administration
- [ ] Team queues, global search, compliance and credit-risk roles

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- CONTRIBUTING -->
## Contributing

This project is spec-driven: specs in `openspec/specs/` win over code. The
short version of the process in [AGENTS.md](AGENTS.md):

1. Read the relevant spec and the module's code.
2. Propose the change in `openspec/changes/<id>/` (proposal, tasks, spec
   deltas) before writing code: `pnpm exec openspec ...`.
3. Implement per `tasks.md`. Every scenario gets a test whose name starts with
   its acceptance-criteria ID.
4. Update the docs in the same commit as the behaviour they describe.
5. Keep `pnpm build && pnpm test` green, then open a pull request.

Commits follow Conventional Commits with a required scope, for example
`feat(booking): reject duplicate booking requests`. Pull request titles are
`[<change-id>] <plain-language summary>`. A human reviews and merges every
pull request.

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- LICENSE -->
## License

No license file is included. This is a private challenge submission, and no
rights to use, copy or distribute it are granted.

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- CONTACT -->
## Contact

Nathalia Mancilla: [@nathaliamancilla-wc](https://github.com/nathaliamancilla-wc)

Project link: [https://github.com/nathaliamancilla-wc/whitebank-lending](https://github.com/nathaliamancilla-wc/whitebank-lending)

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- ACKNOWLEDGMENTS -->
## Acknowledgments

- [Best-README-Template](https://github.com/othneildrew/Best-README-Template), the layout of this README
- [OpenSpec](https://github.com/Fission-AI/OpenSpec), for specs and change proposals
- [Lucide](https://lucide.dev), for icons
- [Fontsource](https://fontsource.org), for Bricolage Grotesque, Manrope and JetBrains Mono
- [Shields.io](https://shields.io), for the badges

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- MARKDOWN LINKS & IMAGES -->
[product-screenshot]: docs/images/officer-referrals.png
[node-shield]: https://img.shields.io/badge/node-26-339933?style=for-the-badge&logo=nodedotjs&logoColor=white
[node-url]: https://nodejs.org
[pnpm-shield]: https://img.shields.io/badge/pnpm-9-F69220?style=for-the-badge&logo=pnpm&logoColor=white
[pnpm-url]: https://pnpm.io
[data-shield]: https://img.shields.io/badge/data-synthetic_only-d88728?style=for-the-badge
[next-shield]: https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white
[next-url]: https://nextjs.org
[react-shield]: https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB
[react-url]: https://react.dev
[tailwind-shield]: https://img.shields.io/badge/Tailwind_CSS-0F172A?style=for-the-badge&logo=tailwindcss&logoColor=38BDF8
[tailwind-url]: https://tailwindcss.com
[nest-shield]: https://img.shields.io/badge/NestJS-E0234E?style=for-the-badge&logo=nestjs&logoColor=white
[nest-url]: https://nestjs.com
[ts-shield]: https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white
[ts-url]: https://www.typescriptlang.org
[postgres-shield]: https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white
[postgres-url]: https://www.postgresql.org
[typeorm-shield]: https://img.shields.io/badge/TypeORM-FE0803?style=for-the-badge&logo=typeorm&logoColor=white
[typeorm-url]: https://typeorm.io
[turbo-shield]: https://img.shields.io/badge/Turborepo-000000?style=for-the-badge&logo=turborepo&logoColor=white
[turbo-url]: https://turbo.build
[jest-shield]: https://img.shields.io/badge/Jest-C21325?style=for-the-badge&logo=jest&logoColor=white
[jest-url]: https://jestjs.io
[vitest-shield]: https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white
[vitest-url]: https://vitest.dev
