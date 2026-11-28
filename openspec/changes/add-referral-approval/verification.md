# Verification: add-referral-approval

Manual walk for task 8.3, 2026-11-29 (just after midnight, Philippine time),
in Chrome, on the development database after `pnpm db:reset` (the
`CreateReferralReview` migration; `db:migrate`, `db:revert` and `db:reset`
each ran once during task 2.1).

**Environment note.** The dev API on port 4000 (`node dist/main`, PID 32667,
started 23:53) answered 404 to `POST /cases/:id/referral/approval`, so it was
serving code from before this slice's routes. As in slices 3 and 4, the walk
ran on a separate pair without touching the user's processes: the built API
on port 4100 (PID 39157) and a production console on port 3100 (PID 39232)
built with `API_URL=http://localhost:4100`. Both were stopped afterwards by
PID (ports 3000 and 4000 untouched), and the console was rebuilt with its
normal settings. **The user's dev API needs a restart** (and `pnpm db:migrate`
if its database was not reset) to serve this slice.

Sign-in used the console's `/api` proxy with the demo password shown on the
sign-in page. Steps marked "proxy" were sent the same way; every other step
went through the page.

## F2 and V1–V3: Joel Reyes, referral to Disbursed

| # | Who | Step | Observed |
|---|---|---|---|
| 1 | Paolo Tan | Submit Joel Reyes ₱200,000 / 36 / ₱45,000 (proxy) | 201, PL-000001, `REFERRED`, score 612, grade C, reasons `SCORE_GREY_ZONE`, `THIN_FILE` |
| 2 | Paolo Tan | Referrals queue | "Referred cases, 1 case": PL-000001, Joel Reyes, ₱200,000.00, both reason labels |
| 3 | Paolo Tan | Open PL-000001 (V1) | Decision: "Referred for review", score 612 (grade C), DTI 27.2%, both reasons, four knockout rules "Pass". "Referral review": "Why it was referred" with both labels; "Automated recommendation: Approve as requested: ₱200,000.00 for 36 months"; form with Approve as requested (selected), Counter-offer, Decline |
| 4 | Paolo Tan | Choose Counter-offer; type 120,000 and 36; reason "Thin file: reduce exposure"; rationale "Thin file: start with a smaller loan"; Submit recommendation | Dialog "Send this recommendation?": "Counter-offer: ₱120,000.00 for 36 months. The case moves to Pending approval for an approver." |
| 5 | Paolo Tan | Cancel | Dialog closes; the API still has `REFERRED`, 2 history entries, no recommendation (nothing sent) |
| 6 | Paolo Tan | Submit again and confirm | Page shows "Pending approval"; "Recommendation: Counter-offer: ₱120,000.00 for 36 months, by Paolo Tan …"; "Override reason: Thin file: reduce exposure. Rationale: “Thin file: start with a smaller loan”"; history adds `RECOMMENDED_COUNTER_OFFER` Referred → Pending approval |
| 7 | Paolo Tan | `POST …/referral/approval` (proxy, R2) | 403 "Your role does not allow this action."; case still `PENDING_APPROVAL`, 3 history entries |
| 8 | Rina Aquino | Open PL-000001; click Approve | Dialog "Approve this loan?": "Counter-offer: ₱120,000.00 for 36 months. The case moves to Approved and becomes an offer for the borrower." |
| 9 | Rina Aquino | Cancel, then Approve again and confirm | Cancel sent nothing (still 3 entries). After confirming: status Approved; "Approved by Rina Aquino …"; Offer: ₱120,000.00, 36 months, "1.6% per month add-on (grade C)", interest ₱69,120.00, total repayable ₱189,120.00; history adds `REFERRAL_APPROVED` by Rina Aquino (Approver) |
| 10 | Paolo Tan | Accept offer and e-sign (proxy) | 200, `SIGNED` |
| 11 | Marco Bautista | Bookings queue (proxy) | PL-000001, ready to prepare, amount 12,000,000 centavos, tenor 36 (the approved counter-offer, A-56) |
| 12 | Marco Bautista | Prepare with all three checklist items (proxy) | 200, `PENDING_BOOKING_CHECK` (the decision item passes for the approved referral) |
| 13 | Ella Reyes | Approve the booking (proxy) | 200, `DISBURSED`; account principal 12,000,000, interest 6,912,000, total 18,912,000 centavos, 160 bp, 36 months, 36 rows: rows 1–35 525,333, row 36 525,345; disbursement 12,000,000; history `APPLICATION_SUBMITTED`, `DECISION_REFERRED`, `RECOMMENDED_COUNTER_OFFER`, `REFERRAL_APPROVED`, `OFFER_ACCEPTED_AND_SIGNED`, `BOOKING_PREPARED`, `LOAN_BOOKED`, `LOAN_DISBURSED` |
| 14 | Ella Reyes | Open PL-000001 | Status Disbursed; principal ₱120,000.00, interest ₱69,120.00 (1.6% per month, 36 months), total ₱189,120.00, "₱120,000.00 paid"; schedule row 1 ₱3,333.33 + ₱1,920.00 = ₱5,253.33; the page shows ₱5,253.45 for the last row |

## V4: Maria Santos ₱400,000, above Jose's authority

| # | Who | Step | Observed |
|---|---|---|---|
| 1 | Paolo Tan | Submit Maria Santos ₱400,000 / 24 / ₱85,000, recommend approve as requested (proxy) | PL-000002 `REFERRED` (`AMOUNT_ABOVE_AUTO_LIMIT`, grade B); recommendation 200 |
| 2 | Jose Santos | Approvals queue | "Awaiting approval, 2 cases": PL-000001 Joel Reyes, ₱120,000.00, 36 months, "Counter-offer … (Thin file: reduce exposure), recommended by Paolo Tan · score 612 (grade C)" with no flag; PL-000002 Maria Santos, ₱400,000.00, 24 months, "Approve as requested …· score 726 (grade B)" flagged "Above your approval authority" |
| 3 | Jose Santos | Open PL-000002 | No Approve button; note "This amount is above your approval authority of ₱200,000.00. An approver with enough authority must approve it."; Decline shown (disabled until a reason is typed) |
| 4 | Jose Santos | `POST …/referral/approval` (proxy) | 403 "This amount is above your approval authority. An approver with enough authority must approve it."; case still `PENDING_APPROVAL`, 3 history entries |
| 5 | Rina Aquino | Approve PL-000002 (proxy) | 200, `APPROVED`, decided by Rina Aquino |

Also seen: while still signed in as Paolo, the approvals queue page showed
"Your role does not allow this queue." (role refusal from the API).
