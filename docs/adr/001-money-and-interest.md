# ADR-001: Money as integer centavos; add-on interest with remainder in the last installment

Status: Accepted (2026-11-28). Amended 2026-11-29 (change align-with-brief): R6 reworded and R8 added, approved by Nathalia. Amended 2026-11-30 (change add-audit-log-and-alerts): R8 extended to the estimated installment, approved by Nathalia.

## Context

Loan Operations and Finance "won't accept a centavo out of place". JavaScript
numbers are binary floats: `0.1 + 0.2 !== 0.3`, so peso amounts held as floats
drift when summed or multiplied. The brief requires exact money, a schedule that
reconciles to principal plus interest, and a documented rounding rule. The PRD
(P2) says the core, not lending, owns schedule calculation.

## Decision

- R1: Every monetary amount is an integer number of centavos, in code
  (`number`, asserted with `Number.isSafeInteger`), in Postgres (`BIGINT`), and
  in the API (fields end in `Centavos`). No floats, no `toFixed`, no peso
  decimals in storage or arithmetic.
- R2: Interest rates are integer basis points per month (1.2% = 120 bp).
- R3: Add-on interest = principal × rate_bp × tenor ÷ 10,000, rounded half-up to
  the centavo, computed once per loan with integer arithmetic.
- R4: Schedule rows: principal part = floor(principal ÷ tenor), interest part =
  floor(interest ÷ tenor); the final row absorbs both remainders. The sum of
  rows equals principal, interest and total exactly. This is tested (B3).
- R5: All rounding goes through one module (`money.ts`); nothing else divides money.
- R6: The schedule is calculated by the simulated core service, not by lending
  code (PRD P2). Lending stores the schedule the core returns as a read-only
  snapshot taken at booking; the core stays the system of record, and the
  stored rows are append-only.
- R7: Pesos are formatted for display only, in the UI, from centavos.
- R8: The offer's interest and total repayable are calculated by lending's
  money module (R3), with the same formula the simulated core uses. This
  stands in for the core's calculation (quote) API that the PRD describes
  (A-71). The booking reply is checked against these figures
  (`booking/core-reply.ts`), so a core that disagrees is a failed booking, not
  a silent change. With a real core, `CoreBankingPort` gains a quote method,
  offers read the quote, and the reply check compares against it.
  The quote also gives an **estimated** monthly and last installment from the
  same split (`addOnScheduleAmounts`), shown on the offer as an estimate. It is
  never stored and never checked against the booking: the schedule the core
  returns at booking (R6) stays the only schedule of record.

## Alternatives considered

- **decimal.js with `NUMERIC(14,2)`** (Port Kit's suggestion): exact too, and
  better if we needed fractional centavos (daily accrual). Rejected for now:
  add-on interest needs only integer multiply and one division, and integers
  are simpler to reason about and test. TypeORM returns `NUMERIC` as strings,
  which invites accidental `Number()` conversions.
- **Diminishing-balance (amortizing) interest:** what most banks quote today.
  Rejected for the MVP: per-row rounding is harder to explain and test in the
  time available. The core owns the schedule calculation, so switching later
  changes the simulator, the offer calculation that stands in for the core's
  quote (R8) and the booking reply check.
- **Remainder spread over the first rows / rounding every row:** either makes
  the total drift or makes rows uneven in a non-obvious way.

## Consequences

- Easier: exact reconciliation, simple tests, no float bugs.
- Harder: every API consumer must know amounts are centavos.
- Risk: add-on rates look cheaper than they are. A real launch needs the Truth
  in Lending disclosure with the effective interest rate (deferred).
- Reconsider if: we need daily accrual, fees with fractional rates, or
  multi-currency, which would favour decimal.js.
