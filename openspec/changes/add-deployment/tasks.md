# Tasks: add-deployment

## 1. Code and config

- [ ] 1.1 `apps/api/src/main.ts`: listen on `API_PORT ?? PORT ?? 4000` (D3).
  Typecheck and the existing tests stay green. In the same commit, the
  README Deployment section names the `PORT` fallback and drops the stale
  `NODE_ENV=production` variable, `API_PORT` and seed-once lines (AGENTS.md
  step 6). No new test: the live walk proves the fallback (noted in the
  evidence log).
- [ ] 1.2 Add `railway.json` (D2).

## 2. Provision and deploy (Nathalia's accounts, through the connectors or CLIs)

- [ ] 2.1 Railway: create the project, add Postgres, and add the API service
  from this repo on branch `add-deployment` (D7). Set the variables (D4); the
  session secret is never echoed. Deploy, expose a public domain and check
  `/health`.
- [ ] 2.2 Vercel: create the project from this repo (root `apps/backoffice`,
  production branch `main`), set `API_URL` and `DEMO_PASSWORD` before the
  first build, then deploy.
- [ ] 2.3 After Nathalia merges the PR, switch the Railway service's branch
  to `main` and confirm a redeploy from `main` is healthy.

## 3. Verify and document

- [ ] 3.1 Walk D6 on the live URL. Record it in verification.md.
- [ ] 3.2 README "Deployment": URLs, wiring, redeploy, the seed on every
  deploy and the D5a overlap. Also A-78 and an evidence-log line.
