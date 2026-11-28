# Verification: add-credit-decision

Manual walk for task 8.3, 2026-11-28, in Chrome, after `pnpm db:reset` on the
development database.

**Environment note.** The user's own dev servers were running (API on 4000 in
`nest start --watch` since 13:09, console on 3000). The API child process had
last restarted at 17:26, partway through the slice's edits, and kept serving
that stale code after the full build replaced `dist/` (a touch of `main.ts`
did not trigger a rebuild). On it, `POST /cases` and "Run decision" answered
500: the stale process saved the case but failed at the decision (cases 1 and
2 below). The same request against a fresh process of the built code answered
201. So the walk ran on a separate pair, without touching the user's processes:
the built API on port 4100 and a production console on port 3100 pointed at
it. Both were stopped afterwards and the console was rebuilt with its normal
settings. **The user's dev API on 4000 needs a restart** (stop and re-run
`pnpm --filter @whitebank/api dev`) to serve this slice.

| # | Step | Observed |
|---|---|---|
| 1 | Sign in as `paolo.tan`; open PL-000001 (Maria Santos ₱150,000 / 24, left `SUBMITTED` by the stale server) | Decision section says "Not decided yet." with a "Run decision" button |
| 2 | Click "Run decision" | Page refreshes: Approved, "Auto-approved", score 746 (grade A), debt-to-income 16.1%, all four knockout rules Pass, "ruleset-v1 · scorecard-v1 · Simulated provider data"; history adds `DECISION_AUTO_APPROVED`, Submitted → Approved |
| 3 | New application: Joel Reyes, ₱200,000, 36 months, income ₱45,000 | Opens PL-000004: Referred, "Referred for review", 612 (grade C), DTI 27.2%, reasons "Credit score is in the 600 to 699 review band" and "Thin bureau file: too little credit history to score confidently"; history submitted then `DECISION_REFERRED` |
| 4 | Referrals queue | One case: PL-000004 (link), Joel Reyes, ₱200,000.00, both reason labels |
| 5 | Ramon Cruz ₱50,000 / 12 / ₱60,000, sent from the page through the console's `/api` proxy (`fetch`) | 201, PL-000005, `AUTO_DECLINED`, score null, reason "KYC/AML screening found a sanctions or watchlist match" |
| 6 | "Simulator controls" page: set Credit bureau to "Outage (fails at once)" in the select | The API reports `bureau=outage`; the page states the services are simulated and that switches affect every user |
| 7 | Maria Santos ₱150,000 / 24 / ₱85,000 through the proxy while the bureau is down | 201, PL-000006, `REFERRED`, score null, reason "Credit bureau unavailable: the case needs manual review"; providers bureau unavailable, KYC/AML and core answered. Not declined |
| 8 | Set Credit bureau back to "Working normally" in the select | API reports all three simulators `none` |
| 9 | Sign out; sign in as `marco.bautista` (loan operations); open PL-000001 (approved) and PL-000004 (referred) | PL-000001 opens: Approved, Auto-approved. PL-000004 shows "Case not found". Marco's header has only "Simulator controls", no application links |
| 10 | Development database at the end | 1 APPROVED (PL-000001, via Run decision), 2 SUBMITTED (left by the stale server during debugging), 3 APPROVED (debug request on 4100), 4 REFERRED, 5 AUTO_DECLINED, 6 REFERRED |

Not walked by hand: KYC/AML and core faults, timeouts and malformed replies
(e2e tests `X1: ...` cover them, including the 3-second stuck-provider case),
and the refusal log lines (e2e `R6: refused case read is traceable`).
