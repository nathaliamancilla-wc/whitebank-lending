# Verification: refine-bell-and-filters

Date: 2026-11-30.

Environment: this branch's console on :3200 against its API on :4200 (local dev database), in Chrome, driven by
Claude.

| Check | Result |
|---|---|
| **Audit log filters** | User and Action are now the console's `Select`: the arrow is inside the field with the same padding as every other choice list, and Apply and Clear line up with the fields. Opening Action shows the console's list with its search box. Typing "declined by" and choosing "Declined by an approver", with User Rina Aquino, then Apply, sent `actor=rina.aquino&action=REFERRAL_DECLINED`; only Rina's one decline is listed. Pass |
| **Jose's bell** | A grey cross-circle icon, then "Maria Santos's ₱400,000.00 loan is above your approval authority. Another approver can approve it, or you can decline it." with `PL-000015` under it. Pass |
| **Ella's bell** | A grey clipboard-check icon, then "Ana Dizon's ₱60,000.00 booking was prepared by Marco Bautista and is waiting for your check." with `PL-000013` under it. Pass |

## Tests

| Suite | Result |
|---|---|
| Console | 231 passing (230 before, plus the new keyboard filter test) |
| Typecheck | Clean |
| Lint | Same 3 warnings as `main` |
| Root `pnpm build && pnpm test` | Green: API 119 unit + 276 e2e, console 231 |
