# ADR-006: Deviations from the reference stack

Status: Accepted (2026-11-29, change align-with-brief), approved by Nathalia.

## Context

The challenge asks for the reference stack in the Workflow Port Kit:
- **API:** NestJS 11, TypeORM 0.3, PostgreSQL 15+, class-validator, Swagger,
  `@nestjs/throttler`, decimal.js and RFC 9457 errors, tested with Jest.
- **Web apps:** Next.js 16, React 19, Tailwind 4, shadcn/ui on Radix and
  react-hook-form with Zod, sharing one UI package, tested with Vitest and
  linted with ESLint 9.
- **Tooling:** pnpm 9 and Turborepo, with GitHub Actions running only the jobs
  a diff touches.

The repo follows most of it. A re-review on 2026-11-29 found the places it
does not, with no reason recorded. This ADR records each one.

## Decision

- R1: **No shadcn/ui or Radix.** The console's components
  (`apps/backoffice/src/components/ui/`) are hand-built on the fixed
  WhiteBank tokens in `globals.css`, and a test fails on any colour outside
  them (A-58). shadcn brings its own token set and generated component
  copies, so we would maintain two visual systems. The custom Select keeps
  the keyboard behaviour the staff-console spec requires ("Choice lists are
  usable by keyboard").
- R2: **No shared `packages/ui`.** There is one web app, the staff console.
  The kit's customer web and admin apps are out of scope (domain §11), and a
  shared package earns its keep only once a second app imports it.
- R3: **Integer centavos instead of decimal.js** (ADR-001 R1, with decimal.js
  under its alternatives). Add-on interest needs one multiplication and one
  rounded division, and integers avoid TypeORM's string `NUMERIC`.
- R4: **Node 26** (`.nvmrc`). It satisfies the kit's "22 or later"
  (`engines: >=22`). Local development and CI use the same `.nvmrc`. The
  deployed environment must run Node 22 or later; 26 is what is tested.
- R5: **CI is scoped by path, not by Turborepo package.** On a pull request,
  `verify` (build, typecheck, lint and every test) is skipped when only docs,
  specs, `.claude/` or Markdown changed. `security` always runs, and pushes
  to `main` run everything (A-77). The whole suite takes about 4 minutes, so
  per-package filtering would save little and risk missing cross-package
  breakage.
- R6: **The API's `lint` is `tsc`, not ESLint.** The kit asks for ESLint on
  the web apps, and the console has it. On the API, the port boundary (ADR-005
  R2) is enforced by a unit test, and conventions by review.

Followed as the kit says, for completeness:
- NestJS 11, TypeORM 0.3, PostgreSQL 16, class-validator DTOs, Swagger (local
  only, ADR-002 R3), `@nestjs/throttler`, RFC 9457 errors, Jest;
- Next.js 16, React 19, Tailwind 4, react-hook-form with Zod (every form with
  input fields: sign-in, new application, recommendation, approver's decline,
  booking checklist and reject reason), Vitest, ESLint 9;
- pnpm 9.15.9, Turborepo, GitHub Actions and OpenSpec.

## Alternatives considered

- **Adopt shadcn/ui now:** a large rework of tested screens two days before
  the deadline, for no behaviour gain.
- **Turborepo `--filter=...[origin/main]` in CI:** finer-grained, but a
  change to `packages/contracts` or a shared config could skip a dependent
  app if the filter is wrong. Path scoping is simpler to reason about.

## Consequences

- Easier: one visual system, one app, fast and predictable CI.
- Harder: a second web app (customer or admin) would need a `packages/ui`
  extraction first. Anyone used to shadcn reads hand-built components.
- Reconsider if: a second web app is built (R1, R2), fractional centavos are
  needed (R3), or the suite grows past about 15 minutes (R5).
