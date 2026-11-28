# Tasks: add-staff-auth

Prerequisite (human): PostgreSQL running locally (`docker compose up -d`, or
Homebrew `postgresql@16` with the same user and databases).

## 1. Database foundation

- [ ] 1.1 Add TypeORM, `pg`, `@nestjs/typeorm` to `apps/api`; add `DATABASE_URL`, `DATABASE_URL_TEST`, `SESSION_SECRET`, `DEMO_PASSWORD`, `COOKIE_SECURE`, `ENABLE_API_DOCS` to `.env.example` (local values: `COOKIE_SECURE=false`, `ENABLE_API_DOCS=true`) and remove the dead `CORS_ORIGINS`; add `react-hook-form`, `zod`, `@testing-library/react`, `jsdom` to `apps/backoffice`; verify `pnpm install` and `pnpm build` succeed
- [ ] 1.2 Create `apps/api/src/database/` (data source with `synchronize: false`, migration runner) and a `whitebank_lending_test` database in `docker-compose.yml` (init script); verify `pnpm --filter @whitebank/api db:migrate` runs with no migrations and exits 0
- [ ] 1.3 Wire `TypeOrmModule` into `AppModule` from config (`DATABASE_URL`, or `DATABASE_URL_TEST` when `NODE_ENV=test`), and add Jest e2e global setup (sets `NODE_ENV=test`, `COOKIE_SECURE=false`) that migrates `DATABASE_URL_TEST` and fails fast with "start PostgreSQL: docker compose up -d" when unreachable; verify by running e2e with PostgreSQL stopped (clear message) and started (existing 3 e2e tests pass)
- [ ] 1.4 Add a `postgres:16` service and `DATABASE_URL_TEST` to `.github/workflows/ci.yml`; verify the YAML parses (`node -e` with the `yaml` package or `actionlint` if available) and the service settings match `docker-compose.yml`

## 2. Staff users and seed

- [ ] 2.1 Define the `StaffRole` type and the public `StaffUserView` shape (`id`, `username`, `displayName`, `role`, `authorityCentavos: number | null`, `allowedGrades`, `landingQueue`; no hash) in `apps/api/src/users/`; verify typecheck
- [ ] 2.2 Migration creating `staff_user` (design D2) with unique lower-case username and BIGINT `authority_centavos`, mapped through a column transformer that returns a safe-integer `number` (ADR-001 R1); verify migrate up and down both succeed
- [ ] 2.3 Idempotent seed of the six users in docs/domain.md §2 (usernames `first.last`) with bcryptjs cost 12 from `DEMO_PASSWORD`, plus `pnpm db:reset` (drop, migrate, seed); the seed refuses to run when `DEMO_PASSWORD` is unset; automated test `seed is idempotent and matches docs/domain.md §2` (run seed twice against the test DB → exactly six users with the expected roles, authorities and grades); verify it passes
- [ ] 2.4 Document `pnpm db:reset` and the PostgreSQL prerequisite in a root `README.md` "Run locally" section; verify the commands run as written

## 3. Session, guards and decorators (interfaces first)

- [ ] 3.1 Add `@nestjs/jwt`, `bcryptjs`, `cookie-parser`; define `SESSION_TTL_SECONDS = 3600`; validate `SESSION_SECRET` (≥ 32 chars) in config/module initialisation, so e2e apps are checked too; remove `enableCors({ credentials: true })` from `main.ts`; move Swagger into `setupApiDocs(app, env)` that mounts only when `ENABLE_API_DOCS=true`, called from `main.ts`; verify the API refuses to start without the secret and starts with it
- [ ] 3.2 Add `@Public()`, `@Roles()`, `@CurrentUser()` decorators and a session service that issues tokens and verifies them with `algorithms: ['HS256']` (design D4); verify typecheck
- [ ] 3.3 Implement `SessionGuard` (skips `@Public()`; verifies the cookie; re-loads the user so a removed user gets 401; attaches the database role, never the token's `role` claim) and `RolesGuard` (skips `@Public()`; no `@Roles` → 403; role not listed → 403, detail "Your role does not allow this action."); register global guards in this order in `app.module.ts`: `ThrottlerGuard`, `SessionGuard`, `RolesGuard`; mark `/health` public; verify the existing health e2e test still passes
- [ ] 3.4 Implement the sign-in throttle tracker (design D5): key is the normalized username only, normalized exactly as the lookup does (`String`, trim, lower-case; non-string or missing → empty string, never a crash); no IP in the key and no `trust proxy`; verify with unit tests 3.6
- [ ] 3.5 In the problem-details filter, log 5xx at error and 401, 403 and 429 at warn, all with request ID, method, matched route pattern (not `req.originalUrl`) and user ID if known; never bodies, cookies or headers (design D8); verify with unit tests 3.6 (end-to-end checks follow in 5.3)
- [ ] 3.6 Unit tests, all passing:
  - `R6: route without declared roles refuses everyone` (guard with a test-only handler: all three roles rejected with 403)
  - `R1: expired session is refused`, `R1: tampered session is refused` (session service rejects a past `exp` and an altered signature)
  - `throttle key normalizes the username` (`"paolo.tan"`, `" paolo.tan"`, `"Paolo.Tan  "` give the same key; a missing or numeric `username` gives a key without throwing; the key contains no IP)
  - `filter logs refusals by route pattern without personal data` (fake 401/403/429/500 with a query string and a body: log line has request ID, method, route pattern, user ID; no query string, body, cookie or username)

## 4. Sign-in, current user, sign-out (API)

- [ ] 4.1 Implement `POST /auth/sign-in` (`@Public()`; DTO: username and password, both required non-empty strings, password at most 72 bytes (`Buffer.byteLength`); auth routes accept only `Content-Type: application/json` (415 otherwise); username trimmed and lower-cased before lookup), constant-time path for unknown users (design D3), cookie `Max-Age` and token `exp` from `SESSION_TTL_SECONDS`, `Secure` unless `COOKIE_SECURE=false`, `@Throttle` 5/min with the 3.4 tracker; verify with tests 4.5
- [ ] 4.2 Implement `GET /auth/me` (roles: all three) returning the `StaffUserView`; verify with tests 4.5
- [ ] 4.3 Implement `POST /auth/sign-out` (`@Public()`, 204, clears the cookie even when expired); verify with tests 4.5
- [ ] 4.4 Update AGENTS.md "Where to edit" with the auth, users, queues and database locations; verify the paths exist
- [ ] 4.5 E2E tests in `apps/api/test/auth.e2e-spec.ts`, fresh app per `describe` so the throttler never carries over, each named with its AC ID, all passing:
  - `R1: every seeded user can sign in with their role` (loop over all six: 200, role, `authorityCentavos` and `allowedGrades` per domain §2, including Jose Santos 20000000 and A–C)
  - `R1: valid credentials start a session` (200; body has `displayName` "Paolo Tan", `role` "LOAN_OFFICER", `landingQueue` "referrals"; cookie HttpOnly and SameSite=Lax; with `COOKIE_SECURE` unset in a separate app instance, the cookie is `Secure`)
  - `R1: username is not case-sensitive` (`Paolo.Tan` signs in as `paolo.tan`)
  - `R1: wrong password is rejected without revealing which part was wrong` (401, exact detail, no cookie)
  - `R1: unknown username gets the same answer as a wrong password` (status and detail identical)
  - `R1: incomplete sign-in request is rejected` (missing password, empty password, password over 72 bytes (including a 40-character multi-byte one), missing username, numeric username → each 400 with a field error for that field, never 500)
  - `R1: identity fields in the sign-in body are rejected` (extra `role` field → 400, no cookie)
  - `R6: auth routes reject cross-site form posts` (sign-in and sign-out sent as `application/x-www-form-urlencoded` → 415, no cookie set or cleared)
  - `R1: repeated sign-in attempts are throttled before credentials are checked` (own app instance; 5 wrong attempts for `paolo.tan`, then a 6th with the correct password → 429, `application/problem+json`, title "Too many requests", `requestId` present, no cookie)
  - `R1: username variants share one sign-in limit` (own app instance; 5 wrong attempts as `" paolo.tan"`, `"Paolo.Tan"`, `"paolo.tan "` …, then `paolo.tan` → 429)
  - `R1: a forwarded address cannot reset the sign-in limit` (own app instance; 5 wrong attempts for `paolo.tan`, each with a different `X-Forwarded-For` value → 6th is 429)
  - `R1: different users signing in from one browser are not throttled together` (own app instance; all six users sign in once from the same IP → all 200)
  - `R1: session lasts one hour` (cookie `Max-Age=3600`; decoded token `exp - iat === 3600`)
  - `R1: current user returns identity and landing queue` (Rina: `authorityCentavos` is the number 100000000, not a string; grades A–C; landing "approvals")
  - `R1: no session means not signed in` (401)
  - `R1: session of a removed user is refused` (delete the row in the test DB, reuse cookie → 401)
  - `R1: expired session is refused`, `R1: tampered session is refused` (through the HTTP API → 401 problem details)
  - `R1: sign-out clears the session` (cookie-jar agent with `COOKIE_SECURE=false`: sign in, `/auth/me` → 200, sign out → 204 with a cleared cookie, then the same agent's `/auth/me` → 401)
  - `R1: sign-out with an expired session still succeeds` (204, cookie cleared)
  - `R1: passwords are never stored or returned in plain text` (stored value starts with `$2` and is not the demo password; neither the stored hash value nor the demo password appears anywhere in the serialized body of any auth response)

## 5. Queues and access control (API)

- [ ] 5.1 Add `queues` module: `GET /queues/referrals` (LOAN_OFFICER), `GET /queues/approvals` (APPROVER), `GET /queues/bookings` (LOAN_OPERATIONS), each returning `{ items: [], count: 0 }`; verify with tests 5.3
- [ ] 5.2 Add a test-only module (registered only inside the e2e test) with one protected route that declares no roles; verify it is not imported by `AppModule`
- [ ] 5.3 E2E tests in `apps/api/test/access-control.e2e-spec.ts`, all passing:
  - `R6: protected route without a session is refused` (each queue and `/auth/me` → 401)
  - `R6: public routes stay open` (health 200, sign-in not 401 for valid input, sign-out 204)
  - `R6: API docs are off unless enabled for local development` (`setupApiDocs` with `ENABLE_API_DOCS` unset: `/docs` and `/docs-json` → 404; with it `true`: 200, proving the test can fail)
  - `R6: every registered route is public or declares roles` (route inventory via DiscoveryService over `AppModule`, design D6)
  - `R6: route without declared roles refuses everyone` (test-only route from 5.2: each role → 403 `application/problem+json`)
  - `R4: loan officer cannot open the approvals queue` (403, detail "Your role does not allow this action.")
  - `R4: approver cannot open the bookings queue` (403, same detail)
  - `R4: loan operations cannot open the referrals queue` (403, same detail)
  - `R6: role sent by the client is not trusted` (Paolo calls `/queues/approvals` with header `x-role: APPROVER` → 403; with `?role=APPROVER` → 403)
  - `R1: loan officer opens the referrals queue`, `R1: approver opens the approvals queue`, `R1: loan operations opens the bookings queue` (200, `items` is `[]`, `count` is 0)
  - `R6: refused request is traceable` (captured 403 log line's request ID equals the `requestId` in the error body; it has route pattern, user ID; no password, token, display name or query string)
  - `R6: failed sign-in log omits the submitted username` (captured 401 log line lacks `paolo.tan` and the password)
  - `R6: throttled sign-in is logged` (captured 429 log line has request ID and route pattern, and lacks the username)

## 6. Staff console

- [ ] 6.1 Add the `/api/:path*` rewrite to the API (design D7) and a server-side fetch helper that forwards the session cookie and turns a 401 into a redirect to `/sign-in?expired=1`, except for the sign-in call itself; Vitest unit tests for URL building, cookie forwarding, 401 → expired redirect, and sign-in 401 passed through unchanged; verify they pass
- [ ] 6.2 Sign-in page: username and password form (react-hook-form + Zod), shows the API's error detail (a wrong password shows "Username or password is incorrect.", never the expired message), lists the six demo accounts and the demo password (read server-side from the console's own `DEMO_PASSWORD` env var) with a "Demo only · synthetic data" label, and shows API reachability; copes with a non-JSON error body from the proxy (plain-text 500 when the API is down) by showing "The service is unavailable. Try again later."; Vitest tests `R1: demo accounts are labelled`, `P1: console reports the API as reachable`, `P1: console reports the API as unreachable` (unreachable text, form inputs and button disabled, "try again later" message shown); verify they pass
- [ ] 6.3 `proxy.ts` redirecting to `/sign-in` when the cookie is absent, with a matcher excluding `/sign-in`, `/api/*`, `/_next/*` and static files, and the home page `/` routing by session (replacing the old reachability page and its "arrive in slice 1" text); Vitest tests `R1: signed-out visitor is sent to sign-in` (no cookie → `/sign-in`; `/sign-in`, `/api/auth/sign-in` and `/_next/static/x.js` pass through without redirect), `R1: expired session in the console is sent to sign-in` (API 401 → `/sign-in?expired=1`, page shows "Your session has expired. Please sign in again.") and `R1: home page routes by session` (signed-in approver → `/queues/approvals`; no cookie → `/sign-in`); verify they pass
- [ ] 6.4 Session-aware layout header (display name, role, sign-out) and landing routing by role: `/queues/referrals`, `/queues/approvals`, `/queues/bookings`; Vitest test `R1: each role lands on its own queue` covering the role → path mapping and the rendered header (display name, role label, sign-out button) for each role; verify it passes
- [ ] 6.5 Queue pages showing "No cases in this queue yet" for an empty list; Vitest test `R1: empty queue shows a clear message`; verify it passes

## 7. Integration check

- [ ] 7.1 `pnpm build && pnpm typecheck && pnpm lint && pnpm test` all green with PostgreSQL running; record the test count
- [ ] 7.2 Manual walk through the console (not the API directly): sign in as each of the six users within one minute and confirm none gets 429, and each lands on the right queue with the right header; as Paolo, call `/api/queues/approvals` from the browser and see 403 problem details; stop the API and confirm the sign-in page shows it unreachable with the form disabled; sign out and confirm redirect; record results for the PR "Verification" section
- [ ] 7.3 `pnpm exec openspec validate add-staff-auth --strict` passes

## Workflow follow-up

- Re-run the `proposal-verifier` agent on `add-staff-auth` before task 1.1.
- Confirm CI's PostgreSQL service runs the e2e tests on the first push.
- After apply: `/spec-review` and `/lending-code-review` in a fresh session, until clean.
- Archive with `/openspec-archive-change`; check `openspec/specs/` gained `staff-auth`, `access-control`, `work-queues` and `platform-health` changed.
- Add one line to `docs/ai-evidence-log.md`, commit, `/clear`.
