# Verification: align-with-brief

## Automated (2026-11-29)

`pnpm build && pnpm typecheck && pnpm lint && pnpm test`: all green.

- API: 113 unit tests and 247 e2e tests.
- Console: 179 tests in 33 files.

New tests:
- e2e:
  - `D8: Joel's referral shows the bureau, screening and core data`;
  - `X1: an unavailable provider shows no data`;
  - `V3: a decline needs a known reason code`;
  - `B5: the database refuses a decline without a reason code`;
  - `B5: the decline reason code migration undoes and redoes cleanly`.
- Unit:
  - `B5: v1 offer rates are unchanged`;
  - `B5: an unknown product version (including "constructor") throws`
    (named B3 until task 6.4).
- Console:
  - `V1: the console shows the provider data, labelled simulated`;
  - `X1: an unavailable provider shows no data on the case page`;
  - `U1: declining needs a reason code and a reason before its dialog sends`;
  - `V3: a declined case shows the approver's reason code label and reason`;
  - `U3: booking history entries say simulated`.

The recommendation form and the booking checklist and reject reason moved to
react-hook-form with Zod. Their existing tests pass unchanged: the
recommendation tests in `referral-section.test.tsx` and every test in
`booking-section.test.tsx` have no assertion changes. In the same file, the V3
console decline test changed as tasks.md allows: it picks a code first and
asserts the code in the body.

Review round (group 6) adds:
- e2e `B5: the decline reason code migration refuses to undo while codes are
  stored`;
- unit `B5: the offer uses the rates of the case's product version`.

The two version tests in `product.spec.ts` were renamed from B3 to B5.

## Manual walk (Chrome, dev servers :3000 and :4000, dev DB migrated)

Setup through the API: Paolo Tan submitted Joel Reyes, ₱200,000 for 36
months. The case is PL-000009, referred, and its `providerData` is:
- a thin bureau file with 350000 centavos of obligations;
- no sanctions match;
- 2 years as a customer, no stable inflow.

Paolo recommended decline (`INCOME_NOT_SUFFICIENT`). For the history check,
Maria Santos was booked and disbursed by Marco and Ella (PL-000010).

1. **Rina Aquino opens PL-000009.**
   - The decision card's Providers list shows "Thin file · ₱3,500.00 a month
     in obligations · no default · no recent missed payment", "No sanctions
     match" and "2 years as a customer · no stable salary inflow".
   - "Simulated provider data" sits underneath.
2. **The decline needs a code (U1).** With the reason "Agree: income does
   not support the loan" typed and no code chosen, "Decline" is disabled.
   After choosing "Income does not support the repayments", it is enabled.
3. **Confirming declines it.**
   - Clicking "Decline" opens "Decline this loan?", and confirming shows the
     toast "Loan declined.".
   - The referral section reads "Declined by Rina Aquino, Nov 29, 2026, 1:40
     PM (Income does not support the repayments): “Agree: income does not
     support the loan”".
   - History adds "Declined by an approver" (`REFERRAL_DECLINED`).
4. **Marco Bautista opens PL-000010's history (U3).** It reads "Loan booked
   in the simulated core" (`LOAN_BOOKED`, Pending booking check → Booked) and
   "Loan disbursed (simulated)" (`LOAN_DISBURSED`, Booked → Disbursed).

## CI path scoping (task 4.2)

The `changes` job's filter was tried locally on two file lists:
- `docs/a.md`, `openspec/x/spec.md`, `README.md`, `.claude/skills/a/SKILL.md`
  and `.github/pull_request_template.md` match nothing outside the skip list,
  so `code=false` and `verify` is skipped.
- `apps/api/src/x.ts` and `.github/workflows/ci.yml` are kept, so `code=true`.

This PR changes code, so `verify` must run on it. It did: on PR #9, run
46231252540, `changes` passed in 5 s, `verify` ran and passed in 3 min 34 s,
and `security` passed in 56 s.

## Not verified

- A docs-only PR on GitHub, where `verify` would be skipped. Only the
  filter's local run above covers it.
- Deployment: the dev environment details are not yet given (design D8).
