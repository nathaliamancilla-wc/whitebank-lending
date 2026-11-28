# Verification: add-staff-auth

Results for the PR "Verification" section. Recorded 2026-11-28 on macOS,
Node 26, PostgreSQL 16.16 (Homebrew), Chrome, API and console in dev mode.

## Automated (task 7.1)

`pnpm build && pnpm typecheck && pnpm lint && pnpm test`, all green with
PostgreSQL running: 110 tests (95 after task group 7, plus 7 from the code-review fixes in group 8, 4 from group 9 and 4 from group 10).

| Suite | Tests |
|---|---|
| API unit (Jest, `apps/api/src/**/*.spec.ts`) | 29 |
| API end-to-end (Jest, real PostgreSQL, `apps/api/test/*.e2e-spec.ts`) | 56 |
| Console (Vitest + Testing Library, `apps/backoffice/src/**/*.test.ts(x)`) | 25 |

Each test that guards a security control was checked to fail when that
control is removed (deliberate one-line breakages, reverted afterwards).

## Code-review fixes (task group 8)

The three new end-to-end tests (`P4: malformed JSON gets a plain 400`,
`P4: oversized body gets 413`, `P4: unsupported body charset gets 415`) fail
with the task 8.2 wiring removed: the parser text "Unexpected end of JSON
input" comes back, and the other two get 500. They pass with it restored.
Against the built API (`node dist/main.js`): `{"username":` → 400 with the
fixed detail; a 200 KB JSON body → 413 "Request too large"; a normal wrong
sign-in → 401; sign-out → 204; no error lines in the API log.

## Code-review fixes, round 2 (task group 9)

The two new end-to-end tests fail with the task 9.2 wiring commented out:
`P4: deeply nested body gets a plain 400` gets 500, and
`P4: a body at the nesting limit is validated as usual` gets the field error
instead of the nesting detail at 33 levels. Both pass with it restored.
Against the built API (`node dist/main.js`): JSON sign-in bodies nested
16,001 levels (96 KB) and 5,001 levels → 400 "The request body is nested too
deeply."; 32 levels → the usual 400 field error; 33 levels → the nesting
detail; eight 16,001-level bodies with eight different usernames → eight 400s
(before the fix: eight 500s, each logging a stack trace); a nested JSON body
to `/queues/referrals` without a session → 400 (D11 precedence); a normal
wrong sign-in → 401; sign-out → 204; no error lines in the API log.

## Code-review fixes, round 3 (task group 10)

The two new end-to-end tests fail with the task 10.2 wiring absent:
`P4: null character in a body field gets a plain 400` gets 500 (the
PostgreSQL error `invalid byte sequence for encoding "UTF8": 0x00`), and
`P4: null character anywhere in the body is refused` gets 401 for U+0000 in
the password. Both pass with it. Against the built API (`node dist/main.js`):
eight JSON sign-in bodies with eight different usernames containing U+0000 →
eight 400s "The request body must not contain null characters." (before the
fix: eight 500s, each logging a stack trace); U+0000 in a field name sent to
`/queues/referrals` without a session → the same 400 (D12 precedence); a raw
0x00 byte inside a JSON string → the D10 "could not be read" 400; U+0001 in a
username → the normal 401; a normal wrong sign-in → 401; sign-out → 204; a real
sign-in and its queue → 200; the round-3 edge-case probe set re-run (bodies,
content types, encodings, paths, cookies) → no 500; no error lines in the API
log.

## Manual walk through the console (task 7.2)

| Step | Result |
|---|---|
| Sign in as all six seeded users from one browser, one after another (sign-out between) | All six succeeded in 57.6 s; no 429 (API log shows zero 429 lines) |
| Landing queue and header per user | Paolo Tan, Andrea Lim → `/queues/referrals`, "Loan officer"; Rina Aquino, Jose Santos → `/queues/approvals`, "Approver"; Marco Bautista, Ella Reyes → `/queues/bookings`, "Loan operations"; each shows "No cases in this queue yet" and a Sign out button |
| As Rina (approver), open `/queues/bookings` in the console | Page shows "Your role does not allow this queue." (API answered 403) |
| As Paolo (loan officer), open `/api/queues/approvals` in the browser | 403 `application/problem+json`, detail "Your role does not allow this action."; API log line has the same request ID, `GET /queues/approvals 403`, Paolo's user ID, no query string or personal data |
| Sign out from the header | Redirected to `/sign-in`; `/api/auth/me` in that browser returns 401 problem details; opening `/queues/referrals` lands on `/sign-in` |
| Stop the API, open `/sign-in` | Page renders, shows "API unreachable", "The service is unavailable. Try again later.", username, password and Sign in are disabled |
| `main.ts` docs flag: start the built API with `ENABLE_API_DOCS=false`, then with `true` | `false`: `/docs` and `/docs-json` 404 (health 200). `true`: both 200, listing the seven routes |
| Signed-out visitor opens `/` or `/queues/bookings`; junk session cookie on `/` | 307 to `/sign-in`; junk cookie → `/sign-in?expired=1` |

## Not verified

- Docker Compose path (`docker compose up -d` and its init script): Docker is not
  installed on this machine; PostgreSQL 16 came from Homebrew with the same user
  and databases. The compose file was only parsed.
- CI workflow: not yet run on GitHub (first push).
- Session expiry after a real hour in the browser: covered by tests with forged
  expired tokens, not waited out manually.
