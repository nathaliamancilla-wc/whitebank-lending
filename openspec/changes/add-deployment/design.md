# Design: add-deployment

## D1. Topology

```
browser ──https──▶ Vercel (Next.js console)
                     │  /api/* rewrite (same origin, session cookie first-party)
                     ▼
                   Railway: API service (1 replica, Node 26) ──private network──▶ Railway Postgres
```

The console's rewrite (design D7 of add-staff-auth) proxies `/api/*` to
`API_URL`. The browser therefore only talks to the Vercel origin, and the
API needs no CORS. `API_URL` is the Railway service's public HTTPS domain,
because Vercel cannot reach Railway's private network. The API reaches
Postgres over Railway's private network.

## D2. Build and release on Railway

- Railpack (Railway's builder) installs with pnpm, from `packageManager`,
  using the root lockfile.
- `buildCommand` builds only the API and what it depends on.
- `preDeployCommand` runs before traffic switches:
  - `migrate` applies pending migrations (never `reset`, which drops every
    table);
  - `seed` is an idempotent upsert of the seven accounts and six applicants.
  A failed pre-deploy keeps the previous deployment serving.
- `startCommand` is `NODE_ENV=production node apps/api/dist/main.js`. The
  install never sees it, and Express runs in production mode. Both commands use the compiled
  `dist/database/cli.js`, so no ts-node is needed at run time.
- `numReplicas: 1` (README "Known limitations": in-memory simulator state).
- `NODE_ENV` is not a Railway variable. If it were `production` during the
  install, pnpm would skip the dev dependencies (TypeScript, the Nest CLI)
  the build needs. The app code reads it only to choose the test database.
  If Railpack itself sets it during the install and the build fails on a
  missing `nest` or `tsc`, the build command installs the dev dependencies
  explicitly.

## D3. Port

`main.ts` uses `Number(process.env.API_PORT ?? process.env.PORT ?? 4000)`.
`API_PORT` still wins, so local `.env` and tests are unchanged. Railway sets
`PORT`.

## D4. Secrets and settings

- `DEMO_PASSWORD` is a new value, not the `.env.example` default. It is set
  in both Railway (seed) and Vercel (sign-in page), and the sign-in page shows
  it (A-16).
- `SESSION_SECRET` is generated fresh (48 random bytes, base64url, so 64
  characters) and passed straight into Railway's variable setting, never
  echoed, printed or committed. If the tooling can't do that, Nathalia sets
  it herself.
- `COOKIE_SECURE=true`: both hops are HTTPS.
- `ENABLE_API_DOCS` stays unset (ADR-002 R3).

## D5. Rate limits behind the proxy

Nothing changes. The API never keys a limit on the client address (A-14,
A-17, access-control "General request limit is per signed-in user"):
- signed-in requests count per user;
- sign-in counts per username;
- requests without a session share a count per route.

Vercel's proxy addresses therefore don't matter.

## D5a. Redeploys overlap

During a deploy, Railway briefly runs the old and new containers together.
The new one starts with empty fault modes and key memory (README "Known
limitations"). Lending's unique constraints still stop a double booking
(ADR-003). Don't redeploy just before an X1 or X2 demo.

## D6. Verification

On the live URL:
- every role signs in and lands on its queue (R1);
- F1 and F2 run end to end;
- Test Admin sets a bureau outage and a new case is referred (X1);
- `/health` answers without auth through the API domain (P1).

## D7. Branches and order

- The console has no code change, so Vercel builds `main` (production).
  `API_URL` is set before its first build, because the rewrite target is
  fixed at build time.
- The Railway API service first builds from the `add-deployment` branch,
  which holds `railway.json` and the port fallback. After Nathalia merges the
  PR, the service's branch switches to `main`. From then on, pushes to `main`
  redeploy both.
- Vercel picks its Node version from `engines` (22 or later), not `.nvmrc`.
  That is fine under ADR-006 R4, and the README does not claim the console
  runs on 26.

## D8. What changed during provisioning (2026-11-29)

- **Railway skipped `railway.json`.** The Railpack build failed with "No
  start command detected", and the CLI warns that config as code is
  deprecated and read only until 2026-12-01, the deadline day. The same
  settings were set on the service with Railway's API
  (`serviceInstanceUpdate`): builder, build, start, pre-deploy, health check,
  replicas and restart policy. They no longer depend on the file, which stays
  as a mirror.
- **Railway's GitHub app can't see the private repository** ("User does not
  have access to the repo"). The API is deployed with `railway up` from a
  clean checkout of `add-deployment`; `.env` and `node_modules` are excluded
  through `.gitignore`. Task 2.3's branch switch becomes "install the GitHub
  app if automatic API redeploys are wanted", which is optional.
- **The Vercel project's default protection** is Vercel Authentication on
  every URL except the production domain. `whitebank-lending.vercel.app` is
  the production domain and answers publicly (200), so no protection change
  was needed.
