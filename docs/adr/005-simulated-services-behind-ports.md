# ADR-005: Every external service is a simulator behind a port, with fault switches

Status: Accepted (2026-11-28)

## Context

No real bureau, KYC/AML, core banking, e-signature or disbursement provider is
available, and calling any real API is forbidden. The brief requires each
simulated service behind its own interface, replaceable without changing
workflow or decision logic, with a way to trigger failures.

## Decision

- R1: Each external system has a port interface in `packages/contracts`:
  `CreditBureauPort`, `KycAmlPort`, `CoreBankingPort`, `ESignaturePort`,
  `DisbursementPort`.
- R2: Workflow and decision code inject ports by token and never import a
  simulator class. Lint or review enforces this.
- R3: Simulators live in `apps/api/src/simulators/<provider>/`, are wired in one
  module, and answer from seeded synthetic data.
- R4: Every simulator supports faults: `none`, `outage`, `timeout`, `malformed`,
  switchable at runtime from the "Simulator controls" panel and in tests. Only
  the seeded testing account (`TEST_ADMIN`) may use the panel and its API;
  staff roles get 403 (amended by add-simulator-admin, A-65).
- R5: Simulator responses carry `simulated: true`; the UI labels simulated data
  (U3).
- R6: Adapters translate provider faults into typed errors
  (`ProviderUnavailableError`) that the workflow handles per docs/domain.md §10.
  A timeout is bounded (default 3 seconds) so a stuck provider cannot hang a request.
- R7: The simulated core owns schedule calculation and idempotency-key memory
  (ADR-001 R6, ADR-003 R2).

## Alternatives considered

- **Mocks only in tests:** the running app would have no failure modes to demo.
- **Separate simulator services over HTTP:** more realistic, but more to deploy
  for no extra marking value; the port boundary gives the same replaceability.

## Consequences

- Easier: failure demos, deterministic tests, a clear simulation boundary in
  the system diagram.
- Harder: simulators need their own small tests.
- Reconsider if: a real provider sandbox becomes allowed; it plugs into the
  same port.
