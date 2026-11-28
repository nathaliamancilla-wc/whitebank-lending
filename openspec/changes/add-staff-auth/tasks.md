# Tasks: add-staff-auth

Prerequisite (human): PostgreSQL running locally (`docker compose up -d`, or
Homebrew `postgresql@16` with the same user and databases).

## 1. Database foundation

- [x] 1.1 Add TypeORM, `pg`, `@nestjs/typeorm` to `apps/api`; add `DATABASE_URL`, `DATABASE_URL_TEST`, `SESSION_SECRET`, `DEMO_PASSWORD`, `COOKIE_SECURE`, `ENABLE_API_DOCS` to `.env.example` (local values: `COOKIE_SECURE=false`, `ENABLE_API_DOCS=true`) and remove the dead `CORS_ORIGINS`; add `react-hook-form`, `zod`, `@testing-library/react`, `jsdom` to `apps/backoffice` and set Vitest's environment to jsdom with the `@/` alias to `src/`; declare `DATABASE_URL`, `DATABASE_URL_TEST`, `SESSION_SECRET`, `DEMO_PASSWORD`, `COOKIE_SECURE`, `ENABLE_API_DOCS` and `API_URL` in `turbo.json` (`env`/`passThroughEnv`) so Turborepo's strict env mode passes them to build and test, and set `cache: false` on the `test` task (e2e depends on an external database); verify `pnpm install` and `pnpm build` succeed
- [x] 1.2 Create `apps/api/src/database/` (data source with `synchronize: false`, migration runner) and a `whitebank_lending_test` database in `docker-compose.yml` (init script; the README notes `docker compose down -v` for an existing volume, and the e2e global setup creates the test database if it is missing); verify `pnpm --filter @whitebank/api db:migrate` runs with no migrations and exits 0
- [x] 1.3 Make the e2e Jest config run in band (`maxWorkers: 1`), wire `TypeOrmModule` into `AppModule` from config (`DATABASE_URL`, or `DATABASE_URL_TEST` when `NODE_ENV=test`), and add Jest e2e global setup (sets `NODE_ENV=test`, `COOKIE_SECURE=false`) that migrates `DATABASE_URL_TEST` and fails fast with "start PostgreSQL: docker compose up -d" when unreachable; verify by running e2e with PostgreSQL stopped (clear message) and started (existing 3 e2e tests pass)
- [x] 1.4 Add a `postgres:16` service that creates `whitebank_lending_test` itself (`POSTGRES_DB`, since service containers cannot run the compose init script), with `--health-cmd pg_isready` options so e2e waits for it, plus `API_URL=http://localhost:4000` for `pnpm build` (Next fixes rewrite destinations at build time) and test-only `DATABASE_URL_TEST`, `SESSION_SECRET` (a fixed 32+ character test value) and `DEMO_PASSWORD` env values, to `.github/workflows/ci.yml` (the e2e global setup applies the same test defaults locally when unset); verify the YAML parses (`node -e` with the `yaml` package or `actionlint` if available) and the user, password and port match `docker-compose.yml`

## 2. Staff users and seed

- [x] 2.1 Define the `StaffRole` type and the public `StaffUserView` shape (`id`, `username`, `displayName`, `role`, `authorityCentavos: number | null`, `allowedGrades`, `landingQueue`; no hash) in `apps/api/src/users/`; verify typecheck
- [x] 2.2 Migration creating `staff_user` (design D2) with unique lower-case username and BIGINT `authority_centavos`, mapped through a column transformer that returns a safe-integer `number` (ADR-001 R1); verify migrate up and down both succeed
- [x] 2.3 Idempotent seed of the six users in docs/domain.md §2 (usernames `first.last`) with bcryptjs cost 12 from `DEMO_PASSWORD`, plus `pnpm db:reset` (drop, migrate, seed); the seed refuses to run when `DEMO_PASSWORD` is unset; automated test `apps/api/test/seed.e2e-spec.ts`: `seed is idempotent and matches docs/domain.md §2` (run seed twice against the test DB → exactly six users with the expected roles, authorities and grades); verify it passes
- [x] 2.4 Document `pnpm db:reset` and the PostgreSQL prerequisite in a root `README.md` "Run locally" section; verify the commands run as written

## 3. Session, guards and decorators (interfaces first)

- [x] 3.1 Add `@nestjs/jwt`, `bcryptjs`, `cookie-parser`; define `SESSION_TTL_SECONDS = 3600`; validate `SESSION_SECRET` (≥ 32 chars) in config/module initialisation, so e2e apps are checked too; register `cookie-parser` in `configureApp` (`app.setup.ts`), not `main.ts`; remove `enableCors({ credentials: true })` from `main.ts`; move Swagger into `setupApiDocs(app, env)` that mounts only when `ENABLE_API_DOCS=true`, called from `main.ts`; verify the API refuses to start without the secret and starts with it
- [x] 3.2 Add `@Public()`, `@Roles()`, `@CurrentUser()` decorators and a session service that issues tokens and verifies them with `algorithms: ['HS256']` (design D4); verify typecheck
- [x] 3.3 Implement `SessionGuard` (skips `@Public()`; verifies the cookie; re-loads the user so a removed user gets 401; attaches the database role, never the token's `role` claim) and `RolesGuard` (skips `@Public()`; no `@Roles` → 403; role not listed → 403, detail "Your role does not allow this action."); register global guards in this order in `app.module.ts`: `ThrottlerGuard`, `SessionGuard`, `RolesGuard`; mark `/health` public; verify the existing health e2e test still passes
- [x] 3.4 Implement the global throttle tracker (verifies the session cookie with the same secret and HS256 pin; valid → `user:<sub>`, otherwise `anon`, A-17), put `@SkipThrottle()` on the health check (and on sign-out in 4.3), and the sign-in throttle tracker (design D5): sign-in key is the normalized username only, normalized exactly as the lookup does (`String`, trim, lower-case; non-string or missing → empty string, never a crash); no IP in the key and no `trust proxy`; verify with unit tests 3.6
- [x] 3.5 Add `JsonOnlyGuard` (route-level guard: `req.is('application/json')` must be truthy, else 415 with the api-errors title and detail); in the problem-details filter, add the title "Unsupported content type" for 415; log 5xx at error and 401, 403 and 429 at warn, all with request ID, method, matched route pattern (not `req.originalUrl`) and user ID if known; never bodies, cookies or headers (design D8); verify with unit tests 3.6 (end-to-end checks follow in 4.5 for 415 and 5.3 for logging)
- [x] 3.6 Unit tests, each in a `*.spec.ts` next to the file it tests (AGENTS.md), all passing:
  - `R6: route without declared roles refuses everyone` (guard with a test-only handler: all three roles rejected with 403)
  - `R1: expired session is refused`, `R1: tampered session is refused` (session service rejects a past `exp` and an altered signature)
  - `throttle key normalizes the username` (`"paolo.tan"`, `" paolo.tan"`, `"Paolo.Tan  "` give the same key; a missing or numeric `username` gives a key without throwing; the key contains no IP)
  - `JsonOnlyGuard rejects non-JSON content types` (fake requests: `application/json` passes; form-encoded, `text/plain`, missing → 415 with title "Unsupported content type" and the api-errors detail)
  - `global throttle key is per signed-in user` (valid cookie → `user:<id>`; missing, expired or tampered cookie → `anon`)
  - `filter logs refusals by route pattern without personal data` (fake 401/403/429/500 with a query string and a body: log line has request ID, method, route pattern, user ID; no query string, body, cookie or username)

## 4. Sign-in, current user, sign-out (API)

- [x] 4.1 Implement `POST /auth/sign-in` (`@Public()`; DTO: username and password, both required non-empty strings, username at most 64 characters, password at most 72 bytes (`Buffer.byteLength`); `JsonOnlyGuard` on the route (any non-JSON or missing content type → 415 before validation); username trimmed and lower-cased before lookup), constant-time path for unknown users (design D3), cookie `Max-Age` and token `exp` from `SESSION_TTL_SECONDS`, `Secure` unless `COOKIE_SECURE=false`, `@Throttle` 5/min with the 3.4 tracker; verify with tests 4.5
- [x] 4.2 Implement `GET /auth/me` (roles: all three) returning the `StaffUserView`; verify with tests 4.5
- [x] 4.3 Implement `POST /auth/sign-out` (`@Public()`, `@SkipThrottle()`, `JsonOnlyGuard`, accepts an empty JSON object, 204, clears the cookie even when expired); verify with tests 4.5
- [x] 4.4 Update AGENTS.md "Where to edit" with the auth, users and database locations (queues are added in 5.1); verify the paths exist
- [x] 4.5 E2E tests in `apps/api/test/auth.e2e-spec.ts`, fresh app per `describe` so the throttler never carries over; within one `describe`, no username is used for more than 4 sign-ins (split `describe` blocks or use different seeded users to stay under that budget); validation and content-type tests each get their own `describe`; each named with its AC ID, all passing:
  - `R1: every seeded user can sign in with their role` (loop over all six: 200, role, `authorityCentavos` and `allowedGrades` per domain §2, including Jose Santos 20000000 and A–C)
  - `R1: valid credentials start a session` (200; body has `displayName` "Paolo Tan", `role` "LOAN_OFFICER", `landingQueue` "referrals"; cookie HttpOnly and SameSite=Lax; in a separate app instance whose config sets `COOKIE_SECURE` to undefined explicitly (not read from `.env`), the cookie is `Secure`)
  - `R1: username is not case-sensitive` (`Paolo.Tan` signs in as `paolo.tan`)
  - `R1: wrong password is rejected without revealing which part was wrong` (401, exact detail, no cookie)
  - `R1: unknown username gets the same answer as a wrong password` (status and detail identical)
  - `R1: incomplete sign-in request is rejected` (missing password, empty password, password over 72 bytes (including a 40-character multi-byte one), username over 64 characters, missing username, numeric username → each 400 with a field error for that field, never 500)
  - `R1: identity fields in the sign-in body are rejected` (extra `role` field → 400, no cookie)
  - `R1: sign-in and sign-out reject non-JSON requests` (each of form-encoded, `text/plain`, `multipart/form-data` and no content type → 415, title "Unsupported content type", detail as in the api-errors spec, no cookie set or cleared; the same requests as JSON succeed)
  - `P4: non-JSON body to a JSON-only endpoint gets 415` (form-encoded `username=a&password=b&role=X` to sign-in → 415, not 400)
  - `P4: invalid body returns field-level errors` (JSON sign-in without `password` → 400 with an `errors` entry for `password`)
  - `P4: undeclared fields are rejected` (JSON sign-in with an extra field → 400, no cookie)
  - `R1: repeated sign-in attempts are throttled before credentials are checked` (own app instance; 5 wrong attempts for `paolo.tan`, then a 6th with the correct password → 429, `application/problem+json`, title "Too many requests", `requestId` present, no cookie)
  - `R1: username variants share one sign-in limit` (own app instance; 5 wrong attempts as `" paolo.tan"`, `"Paolo.Tan"`, `"paolo.tan "` …, then `paolo.tan` → 429)
  - `R1: a forwarded address cannot reset the sign-in limit` (own app instance; 5 wrong attempts for `paolo.tan`, each with a different `X-Forwarded-For` value → 6th is 429; the unit assertion in 3.6 that the key contains no IP is the primary guard, this checks the wiring end to end)
  - `R1: different users signing in from one browser are not throttled together` (own app instance; all six users sign in once from the same IP → all 200)
  - `R1: session lasts one hour` (cookie `Max-Age=3600`; decoded token `exp - iat === 3600`)
  - `R1: current user returns identity and landing queue` (Rina: `authorityCentavos` is the number 100000000, not a string; grades A–C; landing "approvals")
  - `R1: no session means not signed in` (401)
  - `R1: session of a removed user is refused` (own `describe` using `andrea.lim`, whom no other test in the file uses: delete her row, reuse her cookie on `/auth/me` → 401; reseed in `afterAll`; the queue half of this scenario is tested in 5.3)
  - `R1: expired session is refused`, `R1: tampered session is refused` (through the HTTP API → 401 problem details)
  - `R1: a changed role takes effect at once` (own `describe`: Marco signs in, his role is changed to APPROVER in the test DB, his old cookie on `/auth/me` returns role APPROVER and landing "approvals"; reseed in `afterAll`)
  - `R1: sign-out clears the session` (cookie-jar agent with `COOKIE_SECURE=false`: sign in, `/auth/me` → 200, sign out with `{}` as JSON → 204 with a cleared cookie, then the same agent's `/auth/me` → 401)
  - `R1: sign-out with an expired session still succeeds` (JSON `{}` with an expired cookie → 204, cookie cleared)
  - `R1: passwords are never stored or returned in plain text` (stored value starts with `$2` and is not the demo password; neither the stored hash value nor the demo password appears anywhere in the serialized body of any auth response)

## 5. Queues and access control (API)

- [x] 5.1 Add `queues` module: `GET /queues/referrals` (LOAN_OFFICER), `GET /queues/approvals` (APPROVER), `GET /queues/bookings` (LOAN_OPERATIONS), each returning `{ items: [], count: 0 }`; verify with tests 5.3
- [x] 5.2 Add a test-only module (registered only inside the e2e test) with one protected route that declares no roles; verify it is not imported by `AppModule`
- [x] 5.3 E2E tests in `apps/api/test/access-control.e2e-spec.ts`, fresh app per `describe` (as in design D5), all passing:
  - `R6: protected route without a session is refused` (each queue and `/auth/me` → 401)
  - `R6: public routes stay open` (health 200, sign-in with valid credentials as JSON → 200, sign-out with `{}` as JSON → 204)
  - `R1: session of a removed user is refused` (queue half: own `describe` using `andrea.lim`: delete her row, reuse her cookie on `/queues/referrals` → 401; reseed in `afterAll`)
  - `R6: one user cannot use up another user's request limit` (own app: Paolo makes 100 requests to `/queues/referrals` → the 101st is 429; Andrea Lim's request to the same `/queues/referrals` in that minute → 200, which would fail if the IP tracker were still in use)
  - `R6: health check and sign-out are never rate limited` (own app: 150 `/health` → all 200; 150 sign-outs with `{}` as JSON → all 204)
  - `R6: API docs are off unless enabled for local development` (`setupApiDocs` with `ENABLE_API_DOCS` unset: `/docs` and `/docs-json` → 404; with it `true`: 200, proving the test can fail; the `main.ts` call is checked in the 7.2 manual walk)
  - `R6: every registered route is public or declares roles` (route inventory via DiscoveryService over `AppModule`, design D6; also asserts the seven known routes are found: health, sign-in, sign-out, me, three queues, so an empty discovery fails)
  - `R6: route without declared roles refuses everyone` (test-only route from 5.2: each role → 403 `application/problem+json`)
  - `R4: loan officer cannot open the approvals queue` (403, detail "Your role does not allow this action.")
  - `R4: approver cannot open the bookings queue` (403, same detail)
  - `R4: loan operations cannot open the referrals queue` (403, same detail)
  - `R6: role sent by the client is not trusted` (Paolo calls `/queues/approvals` with header `x-role: APPROVER` → 403; with `?role=APPROVER` → 403)
  - `R1: loan officer opens the referrals queue`, `R1: approver opens the approvals queue`, `R1: loan operations opens the bookings queue` (200, `items` is `[]`, `count` is 0)
  - `R6: refused request is traceable` (captured 403 log line's request ID equals the `requestId` in the error body; it has route pattern, user ID; no password, token, display name or query string)
  - `R6: failed sign-in log omits the submitted username` (captured 401 log line lacks `paolo.tan` and the password)
  - `R6: throttled sign-in is logged` (own `describe` and app, six attempts as `ella.reyes`: captured 429 log line has request ID and route pattern, and lacks the username)

## 6. Staff console

- [x] 6.1 Add the `/api/:path*` rewrite to the API (design D7) and a server-side fetch helper that forwards the session cookie and turns a 401 into a redirect to `/sign-in?expired=1`, except for the sign-in call itself; Vitest unit tests for URL building, cookie forwarding, 401 → expired redirect, and sign-in 401 passed through unchanged; verify they pass
- [x] 6.2 Sign-in page: username and password form (react-hook-form + Zod), shows the API's error detail (a wrong password shows "Username or password is incorrect.", never the expired message), lists the six demo accounts and the demo password (read server-side from the console's own `DEMO_PASSWORD` env var) with a "Demo only · synthetic data" label, and shows API reachability; copes with a non-JSON error body from the proxy (plain-text 500 when the API is down) by showing "The service is unavailable. Try again later."; Vitest tests `R1: demo accounts are labelled`, `P1: console reports the API as reachable`, `P1: console reports the API as unreachable` (unreachable text, form inputs and button disabled, "try again later" message shown); verify they pass
- [x] 6.3 `apps/backoffice/src/proxy.ts` redirecting to `/sign-in` when the cookie is absent, with a matcher excluding `/sign-in`, `/api/*`, `/_next/*` and static files, and the home page `/` routing by session (replacing the old reachability page and its "arrive in slice 1" text); Vitest tests `R1: signed-out visitor is sent to sign-in` (no cookie → `/sign-in`; using `unstable_doesMiddlewareMatch` from `next/experimental/testing/server` so the `config.matcher` is exercised, `/sign-in`, `/api/auth/sign-in` and `/_next/static/x.js` do not match), `R1: expired session in the console is sent to sign-in` (API 401 → `/sign-in?expired=1`, page shows "Your session has expired. Please sign in again.") and `R1: home page routes by session` (signed-in approver → `/queues/approvals`; no cookie → `/sign-in`); verify they pass
- [x] 6.4 Session-aware layout header (display name, role, sign-out) and landing routing by role: `/queues/referrals`, `/queues/approvals`, `/queues/bookings`; Vitest tests `R1: each role lands on its own queue` (a successful sign-in navigates to the role's queue; role → path mapping; the rendered header: display name, role label, sign-out button, for each role) and `R1: console sign-out really ends the session` (the control POSTs `{}` with `Content-Type: application/json`; navigates to `/sign-in` only on 204; on a 415 or 500 it shows an error and stays); verify they pass
- [x] 6.5 Queue pages showing "No cases in this queue yet" for an empty list; Vitest test `R1: empty queue shows a clear message`; verify it passes

## 7. Integration check

- [x] 7.1 `pnpm build && pnpm typecheck && pnpm lint && pnpm test` all green with PostgreSQL running; record the test count
- [x] 7.2 Manual walk through the console (not the API directly): sign in as each of the six users within one minute and confirm none gets 429, and each lands on the right queue with the right header; as Paolo, call `/api/queues/approvals` from the browser and see 403 problem details; stop the API and confirm the sign-in page shows it unreachable with the form disabled; sign out, confirm the redirect, then confirm `/api/auth/me` returns 401 in that browser; record results for the PR "Verification" section
- [x] 7.3 `pnpm exec openspec validate add-staff-auth --strict` passes

## 8. Code-review fixes (added 2026-11-28 after `/lending-code-review`)

- [x] 8.1 Add `apps/api/src/common/body-read-errors.ts` (design D10): `toBodyReadException(err)` maps a body-parser error (`expose === true`, numeric 4xx `status`) to an `HttpException` with the fixed detail for 413, 415 or any other 4xx (as 400), and returns anything else unchanged; an Express error middleware passes the result to `next`. Add the 413 title "Request too large" to the problem-details filter. Unit tests in `body-read-errors.spec.ts`: `maps body-parser errors to fixed details` (fake errors: `SyntaxError` 400 `entity.parse.failed`, 413 `entity.too.large`, 415 `charset.unsupported`; each detail is the fixed one and never contains the original message) and `leaves other errors alone` (plain `Error`, an `expose: false` 500, a 4xx without `expose`); verify they pass
- [x] 8.2 In `configureApp` (now typed `NestExpressApplication`), after the request ID and cookie parser, register `useBodyParser('json', { limit: '100kb' })`, `useBodyParser('urlencoded', { extended: true, limit: '100kb' })` and the 8.1 middleware, in that order; type `main.ts`, the e2e `createTestApp`, `apps/api/test/app.e2e-spec.ts` and `apps/api/src/common/auth/json-only.guard.spec.ts` (every `configureApp` caller) with `NestExpressApplication`; verify all existing tests still pass
- [x] 8.3 E2E tests in `apps/api/test/auth.e2e-spec.ts`, in their own `describe`: `P4: malformed JSON gets a plain 400` (`{"username":` and `null` sent as JSON to sign-in → each 400 problem details with detail "The request body could not be read. Send valid JSON."; the response text contains neither "Unexpected" nor "JSON input" nor "is not valid JSON") and `P4: oversized body gets 413` (a JSON sign-in body over 102,400 bytes → 413 problem details, title "Request too large", detail "The request body is too large.", `requestId` present; `Logger.prototype.error` never called) and `P4: unsupported body charset gets 415` (`{}` sent to sign-in as `application/json; charset=latin1` → 415 problem details with the D10 charset detail); verify each fails with 8.2 reverted, then passes
- [x] 8.4 `pnpm build && pnpm typecheck && pnpm lint && pnpm test` green; `pnpm exec openspec validate add-staff-auth --strict` passes; update the test counts in verification.md

## 9. Code-review fixes, round 2 (added 2026-11-28 after `/lending-code-review`)

- [x] 9.1 Add `apps/api/src/common/body-depth.ts` (design D11): `MAX_BODY_DEPTH = 32`, `BODY_TOO_DEEP_DETAIL = 'The request body is nested too deeply.'`, a function `exceedsDepth(value, max)` that walks objects and arrays with an explicit stack (no recursion) and returns as soon as the limit is passed, and an Express middleware `rejectDeepBodies(req, res, next)` that calls `next(new BadRequestException(BODY_TOO_DEEP_DETAIL))` when `req.is('application/json')` and `req.body` is an object or array deeper than `MAX_BODY_DEPTH`, and `next()` otherwise. Unit tests in `body-depth.spec.ts`: `measures nesting without recursion` (32 levels → false and 33 → true, for nested objects, nested arrays and a mix; a 100,000-level value built in a loop → true without throwing; a primitive, `{}` and `null` → false) and `middleware rejects only deep JSON bodies` (fake requests: a 33-level JSON body → `next` gets a `BadRequestException` with status 400 and the fixed detail; a shallow JSON body and a 33-level body with a form content type → `next()` with no argument); verify they pass
- [x] 9.2 In `configureApp`, register `rejectDeepBodies` after the two `useBodyParser` calls and before `bodyReadErrors`; verify all existing tests still pass
- [x] 9.3 E2E tests in `apps/api/test/auth.e2e-spec.ts`, in the `unreadable request bodies` describe: `P4: deeply nested body gets a plain 400` (a JSON sign-in body with `username`, `password` and an undeclared field nested 10,000 levels deep, under 102,400 bytes → 400 problem details with detail "The request body is nested too deeply.", `requestId` present, no session cookie; `Logger.prototype.error` never called) and `P4: a body at the nesting limit is validated as usual` (the same shape nested exactly 32 levels → 400 with an `errors` entry naming the undeclared field and a detail that is not the nesting one; 33 levels → the nesting detail); verify the first fails with 9.2 reverted (500), then both pass
- [x] 9.4 `pnpm build && pnpm typecheck && pnpm lint && pnpm test` green; `pnpm exec openspec validate add-staff-auth --strict` passes; update the test counts in verification.md and record a probe of the built API (a 16,000-level JSON sign-in body → 400 with the fixed detail, no error line in the API log)

## Workflow follow-up

- Re-run the `proposal-verifier` agent on `add-staff-auth` before task 1.1.
- Confirm CI's PostgreSQL service runs the e2e tests on the first push.
- After apply: `/spec-review` and `/lending-code-review` in a fresh session, until clean.
- Archive with `/openspec-archive-change`; check `openspec/specs/` gained `staff-auth`, `access-control`, `work-queues`, and that `platform-health` and `api-errors` changed.
- Add one line to `docs/ai-evidence-log.md`, commit, `/clear`.
