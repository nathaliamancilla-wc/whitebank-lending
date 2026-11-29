# Verification: add-deployment

## Automated

- `pnpm --filter @whitebank/api typecheck`: clean.
- The full suite was unchanged by this change (one env fallback in
  `main.ts`). CI runs on the PR.

## Live walk (2026-11-29, https://whitebank-lending.vercel.app, through the Vercel proxy)

- **P1:** `GET /api/health` → 200 `{"status":"ok"}`. The Railway domain's
  `/health` is public, and `/docs` → 404 (Swagger off, ADR-002 R3).
- **R1:** all seven accounts sign in with the new demo password: officers land
  on referrals, approvers on approvals, operations on bookings, and Test Admin
  has no queue.
- **F1:** Maria Santos, ₱150,000 for 24 months.
  - Scored 746 (A) and `APPROVED` (PL-000001).
  - Accepted and signed, prepared by Marco.
  - Marco's own approval → 403 (R5).
  - Ella's approval → `DISBURSED` with account SIM-PL-96CE3BC7E6.
  - A repeat approval → 200 with the same account (B4).
- **F2:** Joel Reyes, ₱200,000 for 36 months.
  - Scored 612 (C) and referred with `SCORE_GREY_ZONE` and `THIN_FILE`
    (PL-000002).
  - Paolo's approve → 403 (R2).
  - Counter-offer ₱120,000 for 36 months, approved by Rina: interest
    6912000, total 18912000.
  - Accepted, prepared and booked: 36 installments, the first 525333
    centavos.
- **V4:** Maria Santos, ₱400,000, recommended as requested. Jose's approve →
  403.
- **X1:** Paolo setting a fault → 403. Test Admin's bureau outage → a new
  Maria case is `REFERRED` with `BUREAU_UNAVAILABLE`. Fault reset to `none`.
- **Pages:** server-rendered pages load through `API_URL`. Paolo's referrals
  queue and My applications list the new cases, and the sign-in page shows the
  demo password.

Live demo data now holds PL-000001 to PL-000004 from this walk.

## CI (PR #10)

Run 46236472936 passed: changes 6 s, security 42 s, verify 4 min 31 s. Vercel also
built a preview deployment of the PR.

## Not verified

- Automatic API redeploys from `main` (Railway's GitHub app is not
  installed; D8).
