# Proposal: add-staff-auth

## Why

Every later slice (applications, decisions, approval, booking) depends on
knowing who is acting and what their role allows. Compliance requires that
role boundaries hold in the API even if someone bypasses the UI, so the
sign-in, session and deny-by-default guards must exist before any case data
does. This is slice 1 of the build plan.

Acceptance criteria satisfied: **R1** and **R6** in full. **R4** for queues (a
user cannot open another role's queue); case-level R4 lands in slice 2 when
cases exist. **R2, R3, R5** are not testable yet because the approve and book
actions do not exist; this change builds the guard and session they rely on,
and slices 4 and 5 add their scenarios. **P1** changes where the console shows
API reachability.

## What Changes

- **Database foundation**: PostgreSQL connection, migrations, and a one-command
  reset-and-seed for local use and tests. First table: staff users.
- **Seeded staff**: the six users in `docs/domain.md` §2 (two loan officers, two
  approvers with ₱1,000,000 and ₱200,000 authority, two loan operations users),
  with hashed demo passwords.
- **Sign-in, sign-out, current user**: staff sign in with a case-insensitive
  username and password and receive a 1-hour session cookie; sign-out clears it
  (even if expired); a "current user" endpoint returns name, role, authority
  and landing queue.
- **Deny by default**: every API route requires a valid session unless it is
  explicitly public (health check, sign-in, sign-out); every protected route
  must declare the roles allowed, or it refuses everyone. A test fails the build
  if any route is neither.
- **Role queues**: one queue endpoint per role (referrals for loan officers,
  approvals for approvers, bookings for loan operations). They return empty
  lists until later slices create cases.
- **Brute-force protection**: 5 sign-in attempts per minute per username; one generic error for wrong username or wrong password.
- **Staff console**: sign-in page (API reachability, demo accounts labelled
  demo-only), role landing page showing the user's queue, header with name,
  role and sign-out, and redirect to sign-in when the session is missing or
  expired. The home page now routes by session instead of showing reachability.
- **CI**: run the end-to-end tests against a PostgreSQL service.

## Capabilities

### New Capabilities

- `staff-auth`: how staff sign in, hold a session, see who they are, and sign out.
- `access-control`: deny-by-default rules for every API route, role checks, and
  how refusals behave and are logged.
- `work-queues`: the per-role queue each user lands on; later slices add the
  cases that fill them.

### Modified Capabilities

- `platform-health`: the "Console shows API reachability" requirement moves
  from the home page to the public sign-in page, and the home page routes by
  session. The API `/health` requirement is unchanged and stays public.
- `api-errors`: "Invalid input is rejected with field errors" (P4) now applies
  to bodies in a content type the endpoint accepts; a new requirement answers
  any other content type with 415 "Unsupported content type" before validation
  (used by sign-in and sign-out); and a new requirement gives unreadable
  bodies (malformed JSON, over 100 KB, unsupported encoding) a fixed 400, 413
  or 415 instead of the parser's message or a 500 (added after code review
  round 1); and a new requirement answers a JSON body nested more than 32
  levels deep with a fixed 400 instead of a 500 (added after code review
  round 2); and a new requirement answers a JSON body containing the null
  character (U+0000) with a fixed 400 instead of a 500 (added after code
  review round 3).

## Out of scope

- Approve, book, recommend actions and their role tests (R2, R3, R5): slices 4–5.
- Case-level visibility (R4 on individual cases): slice 2.
- SSO, MFA, password reset, user administration, account lockout: deferred,
  PRD LND-PLT-001.
- Authority-limit enforcement (V3, V4): authority is stored now, enforced in slice 5.
- ADR-002 R7 (a refused request changes nothing): this slice has no protected
  route that changes data, so R7 is tested with each state-changing action from
  slice 2 onward.

## Assumptions

Recorded in `docs/assumptions.md`: A-13 (1-hour session), A-14 (5 attempts per
minute per username, no lockout), A-15 (reachability on sign-in page), A-16 (one shared demo
password). The console calls the API through its own origin (a same-origin
proxy) so the session cookie stays first-party; this is a design choice, see
design.md D7.

## ADR rules relied on

ADR-002 R1–R8 as amended on 2026-11-28: R3 now lists sign-out as public,
because sign-out must work with an expired cookie and only clears it, and
allows Swagger docs only when `ENABLE_API_DOCS=true` (local development). Also R1
(hashed passwords), R2 (HttpOnly cookie, short expiry), R4 (deny by default),
R6 (actor from session only), R8 (UI hiding is convenience only). ADR-001 R1
(authority stored and returned as integer centavos). AGENTS.md non-negotiables
1, 2, 4, 5, 13 and 15.

## Impact

- `apps/api`: new `database`, `auth`, `users` and `queues` modules; global
  guards in `common`; new dependencies for PostgreSQL access, password hashing
  and signed tokens.
- `apps/backoffice`: sign-in page (with reachability), landing pages,
  session-aware layout, API proxy; the home page changes.
- `.github/workflows/ci.yml`: PostgreSQL service for end-to-end tests.
- `.env.example`, `docker-compose.yml`: session secret, demo password, test database.
- Already updated alongside this proposal: `docs/acceptance-criteria.md` (R6
  added; P1 covers the console's reachability display), ADR-002 R3 (public
  sign-out, dev-only Swagger), `docs/domain.md` (`first.last` usernames),
  `docs/assumptions.md` (A-13 to A-16).
- Local development and tests now need PostgreSQL running (`docker compose up -d`).
