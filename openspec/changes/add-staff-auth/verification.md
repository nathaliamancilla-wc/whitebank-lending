# Verification: add-staff-auth

Results for the PR "Verification" section. Recorded 2026-11-28 on macOS,
Node 26, PostgreSQL 16.16 (Homebrew), Chrome, API and console in dev mode.

## Automated (task 7.1)

`pnpm build && pnpm typecheck && pnpm lint && pnpm test`, all green with
PostgreSQL running: 102 tests (95 after task group 7, plus 7 from the code-review fixes in group 8).

| Suite | Tests |
|---|---|
| API unit (Jest, `apps/api/src/**/*.spec.ts`) | 25 |
| API end-to-end (Jest, real PostgreSQL, `apps/api/test/*.e2e-spec.ts`) | 52 |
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
