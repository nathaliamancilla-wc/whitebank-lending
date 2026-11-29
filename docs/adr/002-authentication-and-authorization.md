# ADR-002: Seeded sign-in, deny-by-default guards, and service-layer authority checks

Status: Accepted (2026-11-28). Amended 2026-11-28: R3 adds sign-out (change add-staff-auth), approved by Nathalia; Swagger dev-only exception approved by Nathalia.

## Context

Compliance is strict about who can do what. The brief requires test sign-in for
three seeded roles (plus, since add-simulator-admin, one seeded testing role,
`TEST_ADMIN`, that switches simulator faults and reads every case but acts on
none: A-65, A-66), backend enforcement ("a loan officer cannot approve, an
approver cannot book"), maker-checker, and authority limits that hold even if
someone bypasses the UI. SSO and MFA (PRD LND-PLT-001) are out of scope.

## Decision

- R1: Staff sign in with a seeded username and password. Passwords are stored
  as hashes (argon2 or bcrypt). Demo credentials are listed on the sign-in page
  and labelled as demo-only.
- R2: A successful sign-in sets a signed, `HttpOnly`, `SameSite=Lax` session
  cookie (JWT, short expiry). Tokens never go into `localStorage`.
- R3: A global guard rejects every request without a valid session (401),
  except routes explicitly marked public: `/health`, sign-in and sign-out.
  Sign-out is public because it must work with an expired cookie; it only
  clears the cookie and reads or changes no data. Dev-only exception: the
  Swagger docs (`/docs`, `/docs-json`) are mounted only when
  `ENABLE_API_DOCS=true`, which is never set on a deployed environment.
- R4: A global roles guard rejects any endpoint that does not declare its
  allowed roles (deny by default), and any caller whose role is not listed (403).
- R5: Rules that depend on the case, not just the role, are checked in the
  service layer inside the same transaction as the change: approval authority
  (amount and grade), maker-checker (preparer ≠ checker by user ID),
  recommender ≠ approver, and case visibility.
- R6: The acting user is read from the session only. Request bodies never carry
  an actor, role or authority.
- R7: Every denied attempt returns problem details and changes nothing; the
  case is unchanged after a 403 (tested: R2, R3, R5, V4).
- R8: The UI hides actions a role cannot take, as a convenience only.

## Alternatives considered

- **Role picker without passwords:** fastest, but "anyone can be anyone" is a
  weak story for a Compliance-minded panel.
- **Authorization in the UI only:** fails the brief outright.
- **Policy engine (CASL, OPA):** more flexible; overkill for three roles and
  four rules, and harder to trace in a 7-minute walkthrough.

## Consequences

- Easier: one place to see each endpoint's roles; authority and maker-checker
  are testable as plain service functions.
- Harder: role checks live in two layers (guard for role, service for case
  rules); the code review skill checks both.
- Risk: seeded demo passwords. Acceptable for synthetic data; replaced by SSO
  and MFA in production.
- Reconsider if: roles become tenant-configurable or approval matrices grow
  (PRD LND-WF-004), which would favour a policy engine.
