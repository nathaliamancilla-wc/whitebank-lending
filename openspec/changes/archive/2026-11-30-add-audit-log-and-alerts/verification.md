# Verification: add-audit-log-and-alerts

Date: 2026-11-30.

Environment:
- this branch's API on :4200 (built from the worktree) and its console on :3200 (`next dev`, `API_URL` pointing at
  :4200);
- the local dev database, seeded with `db:seed` (the upsert added the three applicants);
- Chrome, driven by Claude.

## Data created through the local API

Paolo Tan submitted:

| Case | Application | Result |
|---|---|---|
| PL-000011 | Kyla Mendoza, ₱30,000 / 12 | AUTO_DECLINED, `AGE_OUT_OF_RANGE`, not scored |
| PL-000012 | Paul Villanueva, ₱50,000 / 12 | AUTO_DECLINED, `AGE_OUT_OF_RANGE`, not scored |
| PL-000013 | Ana Dizon, ₱60,000 / 12 | APPROVED, score 713 (D2 and D3 as designed) |
| PL-000014 | Joel Reyes, ₱200,000 / 36 | REFERRED, 612 |
| PL-000015 | Maria Santos, ₱400,000 / 24 | REFERRED, `AMOUNT_ABOVE_AUTO_LIMIT` |

Then:
- Paolo recommended PL-000015 as requested.
- Paolo recorded Ana's acceptance.
- Marco Bautista prepared Ana's booking.

## Chrome walk

| What | Result |
|---|---|
| **Marco's bell (R5)** | 0 cases. The panel says "Nothing is waiting for you.", although the bookings queue holds PL-000013 awaiting a check that Marco prepared. Pass |
| **Ella's bell (R1)** | 1 case: "PL-000013 · Ana Dizon, Check booking", plus "View all in Bookings". Clicking the entry opened `/cases/<id>#booking` with the booking check. Pass |
| **Offer, estimated installment (B5)** | Ana's offer shows Amount ₱60,000.00, Tenor 12 months, Interest ₱10,080.00, Total repayable ₱70,080.00 and "Est. monthly installment ₱5,840.00". There is no "last" line, because the installments are equal. Five tiles on one row at 1280 px, with the values lined up. Pass |
| **Paolo's bell (R1)**, walked after the spec review | 3 cases, all "Recommend a decision": PL-000014 (Joel Reyes), PL-000008 and PL-000004 (Maria Santos), each linking to `/cases/<id>#referral`, plus "View all in Referrals". Pass |
| **Jose's bell (R1)** | 1 case: "PL-000015 · Maria Santos, Decline only: outside your approval authority". Pass at the time. After the code review the bell gives the approvals queue's own reason, "Above your approval authority", because another approver could still approve it |
| **Test Admin's audit log (B6, P4)** | See below. Pass |

Test Admin's audit log:
- "Audit log" sits under Testing.
- The page lists every case's entries newest first, with time, actor and role, a case reference link, the
  plain-language action with its code, and the status change.
- The note says sign-ins and simulator switches are not recorded.
- `?case=12345` keeps the form and shows "Case reference must look like PL-000005." under the Case field.
- `?actor=marco.bautista` lists only Marco's 10 entries.
- The unfiltered page shows 50 rows and an "Older entries" link (`?before=24`).
- Nothing overflows sideways.

**Found and fixed during the walk.** At Chrome's 590 px minimum, the bell's panel was anchored to the bell, so it
ran off the left edge of the screen. It now anchors to the top bar's right edge (`notification-bell.tsx`), and was
checked again at 1280 px.

## Tests

`pnpm build && pnpm test` from the root: green.

| Suite | Before | Now | Added |
|---|---|---|---|
| API unit | 118 | 119 | B3 installments |
| API e2e | 263 | 276 | D2, D3, B3, and ten audit-log tests (the default-limit test was added in review) |
| Console | 204 | 230 | audit page, audit filters, notifications, bell, installment tile, shell (seven added in review) |

Every changed assertion adds the new values; none is loosened (proposal Impact).
