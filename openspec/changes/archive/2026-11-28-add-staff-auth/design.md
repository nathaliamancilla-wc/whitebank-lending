# Design: add-staff-auth

## Context

The API (NestJS 11) has a health endpoint, RFC 9457 errors, request IDs,
validation and a global rate limiter, but no database and no notion of a user.
The console (Next.js 16) has one page that pings the API. See proposal.md for
why this comes first, and the three spec deltas for the required behavior.
ADR-002 fixes the authentication approach; this design fills in how.

## Goals / Non-Goals

**Goals:**
- A route cannot be added without someone deciding who may call it (the
  default is "nobody").
- Every guard decision is provable by an automated test against a real
  PostgreSQL, including the route-inventory check.
- One command resets and seeds the database, for tests, demos and debugging.

**Non-Goals:**
- Case-level authorization (which case a user may see or act on): a
  service-layer concern added with cases in slice 2.
- Token refresh, server-side session revocation lists, user management screens.

## Decisions

### D1. PostgreSQL via TypeORM 0.3 with explicit migrations

The Port Kit reference stack. Schema changes only through migration files
(`synchronize: false`), so the database a reviewer runs matches the code.
Entities live with their module; migrations in `apps/api/src/database/migrations`.
*Alternatives:* Prisma (nicer DX, but off the reference stack, and its query
layer hides the `SELECT ... FOR UPDATE` that ADR-003 needs); raw `pg` (no
migration tooling).

### D2. Staff table and seed

`staff_user`: id (uuid), username (unique, lower-case `first.last`, per
docs/domain.md §2), display_name, role
(enum `LOAN_OFFICER | APPROVER | LOAN_OPERATIONS`), password_hash,
authority_centavos (BIGINT, null for non-approvers), allowed_grades (text[],
null for non-approvers), created_at. The seed script is idempotent (upsert by
username) and hashes `DEMO_PASSWORD` from the environment. `pnpm db:reset`
drops, migrates and seeds.

### D3. Password hashing with bcryptjs (cost 12)

ADR-002 R1 allows argon2 or bcrypt. bcryptjs is pure JavaScript, so it needs no
native build on the dev environment or in CI. Comparison runs even when the
username does not exist (against a fixed dummy hash), so response time does
not reveal which usernames exist. Always the async `bcrypt.compare`, never
`compareSync`, so a hash never blocks the event loop for other staff.
*Alternative:* argon2 (stronger against GPU attacks, but a native module; worth
revisiting for production).

### D4. Session as a signed JWT in an HttpOnly cookie

`@nestjs/jwt`, HS256 for signing and verification pinned to `algorithms: ['HS256']`,
secret from `SESSION_SECRET` (the API refuses to start
without it, or if it is shorter than 32 characters). Usernames are trimmed and
lower-cased on sign-in before lookup. Claims: `sub` (user id),
`role`, `iat`, `exp` (1 hour, assumption A-13). Cookie `wb_session`: HttpOnly, SameSite=Lax,
Path=/, `Max-Age=3600` (the same lifetime as the token's `exp`, both from one
`SESSION_TTL_SECONDS = 3600` constant), `Secure` unless `COOKIE_SECURE=false`
(fails closed: unset means Secure; only local http sets `false`). The guard re-reads the user from the
database on each request, so a deleted user or a changed role takes effect
immediately (both tested) and the token never has to carry authority amounts.
Route access: sign-in and sign-out are `@Public()` (sign-out must work with an
expired cookie and only clears it); `/auth/me` declares all three roles.
*Alternatives:* server-side session table (instant revocation, but another
table and a lookup we already do on users); bearer token in localStorage
(readable by any injected script, rejected by ADR-002 R2).

### D5. Two global guards, in order

1. `SessionGuard` (APP_GUARD): skips routes marked `@Public()`; otherwise
   verifies the cookie, loads the user, attaches `{ id, role, authorityCentavos }`
   to the request; else 401. The role attached is the one just read from the
   database, never the token's `role` claim.
2. `RolesGuard` (APP_GUARD): skips `@Public()`; reads `@Roles(...)` metadata;
   no metadata → 403 (deny by default); role not listed → 403.

A `@CurrentUser()` parameter decorator is the only way handlers get the actor.
DTOs never declare actor or role fields, and the global `forbidNonWhitelisted`
validation already rejects bodies that try to send them.

The global limit (100/min) uses a tracker that verifies the session cookie
itself (same secret and HS256 pin as the session service, since the
ThrottlerGuard runs before the SessionGuard): a valid token is keyed
`user:<sub>`, anything else `anon` (A-17). The throttler's storage key also
includes the controller and handler, so counts are per user per route. The
health check and sign-out carry `@SkipThrottle()`, so no one can make them
return 429; the `anon` buckets then only hold requests to protected routes,
which get 401 anyway. Sign-in has its own tracker.

Global guards run in registration order, so `app.module.ts` registers
`ThrottlerGuard`, then `SessionGuard`, then `RolesGuard`. Sign-in gets
`@Throttle` at 5 per minute (A-14) with a custom tracker keyed on the
normalized username only, where the username is normalized exactly as
the sign-in lookup does (string, trimmed, lower-cased; a missing or non-string
value becomes an empty string, never a crash, and validation then answers 400).
Guards run before validation, so the tracker cannot rely on the DTO's
transform. The JSON-only check for sign-in and sign-out is a guard
(`JsonOnlyGuard`) applied to those two routes, so it runs before the
ValidationPipe (in Express 5 a text/plain body leaves `req.body` undefined, and
the pipe would otherwise answer 400). It runs after the ThrottlerGuard, so a
415 attempt still counts: a form-encoded one against the username's bucket (a
cross-site post can use up a colleague's allowance, within the A-14 risk); plain
text, multipart or no content type leave `req.body` undefined and so count
against one shared empty-username bucket. 415s
on these public routes are not logged as refusals: they carry no user and no
security signal beyond the 429s, which are logged. This way a throttled attempt never reaches the
password check, guessing one account is blocked, and different staff never
share a bucket. The client IP is deliberately not part of the key: behind the
console's rewrite the API cannot learn the browser's real address (Next fills
`X-Forwarded-For` only when absent and passes a client-supplied value through,
`next/dist/server/base-server.js`), so any IP in the key could be spoofed to
reset the limit. The API does not enable `trust proxy`.
E2E suites get a fresh Nest app (and so fresh in-memory throttler
storage) per `describe` block, and the throttle test uses its own app instance,
so the many sign-ins in other tests never trip the limit.

### D6. Route-inventory test

An e2e test uses Nest's `DiscoveryService` and `Reflector` to list every
controller handler and asserts each one has `@Public()` or a non-empty
`@Roles()`. Routes mounted outside Nest controllers bypass the guards, so the
only such route, Swagger at `/docs` and `/docs-json`, is mounted only when
`ENABLE_API_DOCS=true` (local development; never set on the deployed
environment), per the dev-only exception in ADR-002 R3. A test checks both
paths return 404 when the flag is off. This makes "deny by default" a build-breaking rule rather than a
review comment. The "no roles declared → 403" scenario is tested twice: at the guard level
with a test-only handler, and end to end through a test-only module that only
the e2e test registers, so the response is checked as 403 problem details and
no real route without roles ever ships.

### D7. Same-origin API proxy in the console

Next.js rewrites `/api/:path*` to the API URL. The browser only ever talks to
the console's origin, so the cookie is first-party and no CORS is needed: the
existing `enableCors({ credentials: true })` in `main.ts` is removed, and SameSite=Lax protects authenticated routes from cross-site form posts
(the public sign-in and sign-out routes rely on the JSON-only check instead). Server
components forward the incoming cookie when they call the API directly.
The home page `/` redirects to the user's queue or to `/sign-in`; API
reachability moves to the public sign-in page (platform-health MODIFIED, A-15),
which disables the form when the API is down.
Route protection: a Next.js `proxy.ts` (Next 16's request interceptor)
redirects to `/sign-in` when the cookie is absent, with a matcher that excludes
`/sign-in`, `/api/*` (the API answers for itself) and `/_next/*` and static
files; the API remains the real
check. An expired cookie gets a 401 from the API, and the console's fetch helper
turns any 401 into a redirect to `/sign-in?expired=1` (except the sign-in call
itself, so a wrong password shows its own message), which shows "Your
session has expired. Please sign in again." The sign-in page lists demo
accounts from the console's own server-side `DEMO_PASSWORD` environment
variable (the same value the API seed uses); it is never sent from the API.

### D8. Refusal logging

The problem-details filter logs 5xx at `error` and 401, 403 and 429 at `warn`,
all with request ID, method, the matched route pattern (e.g. `/queues/:name`, not `req.originalUrl`, whose query string could
carry personal data) and user ID (if known). It never logs bodies (so never the
submitted username or password), cookies or headers. The existing 5xx log line
switches from `req.originalUrl` to the route pattern too.

### D9. Tests run against a real PostgreSQL

Guards, uniqueness and later row locks need the real database, so e2e tests
use `DATABASE_URL_TEST` (database `whitebank_lending_test`). Jest global setup
runs migrations; each suite resets and seeds. E2E runs in band
(`--runInBand`, one worker) because all suites share one test database. CI adds a `postgres:16` service.
Unit tests (guards with fake requests, throttle key, filter logging) need no
database; the seed idempotency test uses the test database.

### D10. Unreadable request bodies (added after code review)

Express's body parsers run before routing, so the guards and the
ValidationPipe never see a body they fail to read. Nest re-throws a JSON
`SyntaxError` as `BadRequestException(err.message)`, so the client got the
parser's text, which can quote part of the body
(`@nestjs/core/router/routes-resolver.js`, `mapExternalException`). Every other
body-parser error (413 too large, 415 charset or encoding) passed through
unchanged, and the problem-details filter turned it into a 500 logged with a
stack trace.

Nest registers its own JSON and form parsers at `init()` and skips any parser
already registered under the same name (`ExpressAdapter.isMiddlewareApplied`).
So `configureApp` registers them itself with
`app.useBodyParser('json', { limit: '100kb' })` and
`app.useBodyParser('urlencoded', { extended: true, limit: '100kb' })` (the
default limit, now explicit), followed by one Express error middleware
(`common/body-read-errors.ts`). It turns a body-parser error (an `http-errors`
error with `expose: true` and a 4xx `status`) into an `HttpException` with a
fixed detail: 413 "The request body is too large.", 415 "The request body's
character set or content encoding is not supported.", any other 4xx 400 "The
request body could not be read. Send valid JSON." Any other error passes through
untouched. The filter adds the title "Request too large" for 413. These 4xx are
not refusals, so they are not logged (D8). They never reach the ThrottlerGuard,
but each costs at most a 100 KB read and writes no log line. `configureApp`,
`main.ts` and the e2e `createTestApp` use the `NestExpressApplication` type,
which has `useBodyParser`.

Because the body is read before any guard runs, an unreadable body wins over
every later check: an oversized form-encoded sign-in (or one over the
1000-parameter form limit, also 413) gets 413, not the JSON-only 415, and an
unreadable body sent to a protected route without a session gets 400, 413 or
415, not ADR-002 R3's 401. Both reveal and change nothing, and both were 500s
before this fix. "Over 100 KB" means more than 102,400 bytes.

### D11. Deeply nested JSON bodies (added after code review round 2)

The ValidationPipe always turns the body into a DTO instance with
class-transformer's `plainToInstance` before validating, whether or not
`transform` is on (`@nestjs/common/pipes/validation.pipe.js`, `transform()`),
and class-transformer walks nested objects by recursion
(`class-transformer/cjs/TransformOperationExecutor.js`, `transform`). A JSON
sign-in body nested about 5,000 levels deep (about 30 KB, under the 100 KB
limit) overflowed the stack: 500 and a stack trace in the error log. Sign-in is
public and its limit is per username, so rotating usernames made it unlimited.
`JSON.parse` itself copes (it parsed 16,000 levels), and body-parser's JSON
parser has no depth option (`body-parser/lib/types/json.js`: `JSON.parse` with
an optional reviver only). Its form parser already refuses more than 32 bracket
levels (`a[b][c]…`, which is 33 object levels by the count below) with a 400
(`body-parser/lib/types/urlencoded.js`, `depth` default 32), which the D10
middleware turns into a fixed 400.

So `configureApp` registers one more middleware after the two body parsers and
before the D10 error middleware (`common/body-depth.ts`). For a JSON request
(`req.is('application/json')`) whose parsed body is an object or array, it
measures the nesting with an explicit stack (no recursion, so it cannot
overflow itself) and stops as soon as the body passes `MAX_BODY_DEPTH = 32`, the
form parser's default. Counting: the top-level object or array is level 1, so
`{"a":{"b":1}}` is 2. Too deep → `next(new BadRequestException("The request
body is nested too deeply."))`. The D10 middleware passes that through
unchanged (it has no `expose`), and the problem-details filter answers 400
without logging it (D8). Form bodies are left to the form parser's own limit.

As with D10, the check runs before routing and guards, so a too-deep body wins
over every later check: sent to a protected route without a session it gets
400, not 401. It reveals and changes nothing. Cost: one walk over at most
100 KB, and no log line. The bodies later slices plan (application, applicant,
address, employment) nest far less than 32 levels.

### D12. Null characters in JSON bodies (added after code review round 3)

PostgreSQL text cannot hold the null character: a parameter containing U+0000
fails with `invalid byte sequence for encoding "UTF8": 0x00` (SQLSTATE 22021),
and `SELECT chr(0)` fails with "null character not permitted"; other control
characters (`chr(1)`) store normally. `JSON.parse` accepts `"\u0000"` in a
string, and body-parser's JSON parser adds no check (`JSON.parse` with an
optional reviver only, `body-parser/lib/types/json.js`). class-validator's
`IsString`, `IsNotEmpty` and `MaxLength` accept it too. So a sign-in username
containing it passed validation, reached the lookup in `AuthService`, and the
query failed: 500 and a stack trace in the error log. Sign-in is public and
its limit is per username, so rotating usernames made it unlimited (eight
different usernames gave eight 500s). Every later slice that saves request
text (applicant names, addresses, notes) would hit the same failure.

So the fix is one check for every JSON body rather than a rule per DTO field.
`configureApp` registers one more middleware after `rejectDeepBodies` and
before the D10 error middleware (`common/body-nul.ts`). For a JSON request
(`req.is('application/json')`) whose parsed body is an object or array, it
walks the body with an explicit stack (no recursion, like D11) and looks at
every string value and every field name; on the first one containing U+0000 it
calls `next(new BadRequestException("The request body must not contain null
characters."))`. The D10 middleware passes that through unchanged and the
problem-details filter answers 400 without logging it (D8). It runs after the
depth check, so a body that is both too deep and contains U+0000 gets the
nesting detail. Only the `\u0000` escape reaches this check: a raw 0x00 byte
inside a JSON string is rejected by `JSON.parse` (control characters must be
escaped) and gets D10's "could not be read" 400. Form bodies are not checked: no endpoint accepts them (the
JSON-only routes answer 415 first, and no other route reads a body).

As with D10 and D11, the check runs before routing and guards, so such a body
sent to a protected route without a session gets 400, not 401. It reveals and
changes nothing. Cost: one more walk over at most 100 KB, and no log line.
Query strings and route parameters are not covered: today no route reads them,
and later slices that read them validate them (a UUID route parameter through
a UUID check, as `UsersService.findById` already does). A later slice that
reads free text from a query string (for example a search by applicant name)
must refuse U+0000 there too; see Risks.

## Risks / Trade-offs

- [No PostgreSQL on the developer machine yet] → e2e tests fail fast with a
  clear "start PostgreSQL: docker compose up -d" message instead of skipping.
- [JWT cannot be revoked before expiry] → sign-out clears the cookie; the user
  is re-loaded on every request, so removing a user takes effect at once
  (tested). A stolen cookie stays valid up to 1 hour; acceptable for synthetic
  data, and the reason SSO is the production path.
- [1-hour session may expire mid-demo] → the console redirects to sign-in on
  401 and the user signs in again; record the video in one sitting.
- [In-memory rate limiter] → limits are per API instance; fine for one dev
  instance, needs a shared store if scaled out.
- [Public sign-out allows a cross-site page to sign a user out; public sign-in
  allows login CSRF (signing a victim in as another account)] → low impact with
  synthetic data and a shared demo password. SameSite=Lax protects
  authenticated routes but not these two; sign-in and sign-out therefore require
  `Content-Type: application/json` by allow-list (415 for anything else,
  including no content type), which a cross-site HTML form cannot send and a
  cross-site script cannot send without a CORS preflight the API never grants.
  The console's sign-out sends `{}` as JSON.
- [Per-username limit lets anyone who knows a colleague's username lock them
  out for up to a minute (A-14)] → acceptable for the demo; production would
  add per-IP limits at a trusted edge proxy and SSO.
- [Password longer than 72 bytes is silently truncated by bcrypt] → the DTO
  caps the password at 72 bytes (`Buffer.byteLength`, 400 above that).
- [Signed-out requests to a protected route share a bucket per route] → they
  get 401 anyway; health and sign-out are exempt, and signed-in users each have
  their own count per route (A-17). An anonymous flood can turn later
  signed-out requests on that route into 429 instead of 401 for a minute; a page
  refresh still reaches `proxy.ts`, which redirects to sign-in, because the
  cookie expires with the token.
- [Scripted sign-in lockout: about 6 bad attempts a minute per listed username
  keeps that user locked out indefinitely] → accepted demo risk (A-14).
- [429 log lines carry no user ID] → the ThrottlerGuard runs before the
  SessionGuard; the request ID still traces them.
- [Next fixes rewrite destinations at build time] → `API_URL` must be set when
  `next build` runs (declared in `turbo.json` so strict env mode passes it).
- [No overall cap on sign-in: rotating usernames means each attempt costs a
  cost-12 bcrypt compare (CPU) and allows password spraying] → known risk; a
  global sign-in cap needs a human-chosen number (deferred, A-14).
- [Next proxy returns plain-text 500 when the API is down] → the console treats
  non-JSON error bodies as "service unavailable".
- [Shared demo password] → synthetic data only; listed on the sign-in page and
  in the design notes as a known limitation.
- [D12 covers JSON bodies only] → a later slice that reads free text from a
  query string or route parameter must refuse U+0000 itself, or the database
  answers 500 (design D12).
- [Next 16 `proxy.ts` is new] → it is a convenience redirect only; if it
  misbehaves, the API 401 still protects data.

## Migration Plan

First migration creates `staff_user`. Local: `docker compose up -d`,
`pnpm db:reset`. Dev environment: run migrations and seed on deploy. Rollback:
revert the migration (drop table); no other data exists yet.
