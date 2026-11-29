# Proposal: add-deployment

## Why

The mechanics require a working deployment in the dev environment, and
"Submission quality" scores it. On 2026-11-29 Nathalia decided:
- Vercel is the challenge's dev environment;
- the console runs on Vercel;
- the API and Postgres run on Railway, so the API is one always-on instance.

The API keeps the simulator fault switches and the simulators' memory of
booking keys in process memory (README "Known limitations"). Serverless
functions would lose that state between requests and break the X1 and X2
demos.

## What Changes

- **API port**: `main.ts` listens on `API_PORT`, else `PORT` (which Railway
  sets), else 4000. Local behaviour is unchanged.
- **`railway.json`** (repo root), config as code for the API service:
  - build: `pnpm turbo run build --filter=@whitebank/api`, which builds
    `packages/contracts` first;
  - pre-deploy: run the compiled migration CLI, then the idempotent seed
    (`node apps/api/dist/database/cli.js migrate`, then `… seed`);
  - start: `NODE_ENV=production node apps/api/dist/main.js`;
  - health check: `/health`;
  - restart on failure;
  - one replica.
- **Vercel project settings** (not in the repo): root directory
  `apps/backoffice`, framework Next.js, and the environment variables
  `API_URL` (the Railway API's public URL) and `DEMO_PASSWORD`.
- **Railway variables** (not in the repo):
  - `DATABASE_URL` referencing the Railway Postgres service;
  - a newly generated `SESSION_SECRET`;
  - `DEMO_PASSWORD`;
  - `COOKIE_SECURE=true`;
  - `ENABLE_API_DOCS` unset;
  - `NODE_ENV` unset, so pnpm installs the build tools.
- **Docs**:
  - README "Deployment": the live URLs, how it is wired and how to redeploy;
  - A-78: the hosting decision;
  - README "Deployment": a redeploy briefly overlaps old and new API
    containers (linked from "Known limitations");
  - the seed runs on every deploy (it is an upsert);
  - evidence-log line.

## Capabilities

None. This is infrastructure and an environment-variable fallback (skip_specs).

## Impact

`apps/api/src/main.ts`, `railway.json`, README.md, docs/assumptions.md and
docs/ai-evidence-log.md. Accounts and resources are created on Nathalia's
Vercel and Railway with her sign-in.

## Acceptance criteria

The deployed site passes R1 (each role signs in and lands on its queue), F1
and F2 end to end, X1 (bureau outage set by Test Admin refers) and P1 (health
without auth). These are walked on the live URL, not new tests.

## ADR rules relied on

- ADR-002 R3 (Swagger off when deployed);
- ADR-005 R4 (fault switches);
- ADR-006 R4 (Node 26, from `.nvmrc`).

## Out of scope

- Custom domains.
- A second API replica: the simulator state needs a single instance.
- Moving the simulator state into Postgres.
- Preview deployments per pull request for the API.
