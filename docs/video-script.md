# Video walkthrough script (target 9 minutes, limit 10)

Record on the live site, https://whitebank-lending.vercel.app, after the
`close-audit-gaps` release is deployed (Railway: `railway up --service api`).
Do not redeploy just before recording: a redeploy resets the simulator
switches.

Use two browser profiles, or sign out between roles. Keep this script in a
second window.

| Time | Screen | What to show | What to say (short) |
|---|---|---|---|
| 0:00–0:40 | Sign-in page | Demo accounts list | "A staff console that takes a personal loan from application to booking. Three seeded roles plus a testing account. Every rule is enforced by the API; the UI only hides buttons." |
| **F1 auto-approved** | | | |
| 0:40–1:40 | Paolo → New application | Maria Santos, ₱150,000, 24 months, income ₱85,000. Then show validation: type ₱19,999 → field error | "Limits come from the product, PL v1. The API rejects out-of-limit amounts too, not just the form." |
| 1:40–2:20 | Case page, Decision card | Auto-approved, 746 (A), knockout rules all pass, provider data labelled simulated, **Replay check: identical**, versions ruleset-v1 · scorecard-v1 | "Knockouts run first, then a deterministic scorecard, no AI. The decision record stores the inputs and versions; the page re-runs them and shows the result is identical." |
| 2:20–2:40 | Offer section | Accept and e-sign (simulated borrower) → confirm dialog | "Every consequential action asks for confirmation." |
| 2:40–3:30 | Marco → Bookings queue → case | Tick the checklist → Prepare → **Marco has no Approve button**. Sign in as Ella → Approve → Disbursed | "Maker-checker: the preparer can never approve. The API refuses it too (403)." |
| 3:30–4:00 | Loan account + History | Account number, 24-row schedule, totals line = principal + interest; history: who, what, when for each step | "Money is integer centavos; the last row absorbs rounding, so the schedule reconciles to the centavo." |
| **F2 referred** | | | |
| 4:00–4:30 | Paolo → New application | Joel Reyes, ₱200,000, 36 months, income ₱45,000 → Referred, 612 (C), thin file + grey zone | "A thin bureau file and a grey-zone score refer the case to a person." |
| 4:30–5:20 | Referral review | Applicant data, rule results, reasons, provider data. Counter-offer ₱120,000 / 36 with reason "Thin file: reduce exposure" and a rationale → confirm | "An override needs a reason code and a rationale, or the API rejects it." |
| 5:20–6:00 | Jose → Approvals queue | Approve Joel (within ₱200k). Then open Maria ₱400k (pre-created): flagged, no Approve button | "Authority limits are checked in the API against the approver's stored limit. Jose is blocked above ₱200,000; the case stays in the queue for Rina." |
| 6:00–6:40 | Paolo → accept + sign; Marco prepares; Ella approves | Disbursed; schedule rows 1–35 ₱5,253.33, row 36 ₱5,253.45, total ₱189,120.00 | "Same booking path, with counter-offer terms at the grade C rate." |
| **Failure and safe retry** | | | |
| 6:40–7:40 | Test Admin → Simulator controls | Credit bureau → Outage. Paolo submits Maria ₱150,000 → **Referred: credit bureau unavailable**, not declined. Bureau → None. Paolo → **Decide again** → Auto-approved; Earlier decisions shows the outage referral; history shows both | "An outage never declines. Once the bureau is back, the officer decides again; both decision records are kept." |
| 7:40–8:40 | Test Admin → Core banking → Timeout | Ella approves a prepared booking → Booking failed, in Exceptions. Core → None. Marco → Retry booking → Disbursed. Click Retry again → same account | "The booking key is derived from the case, so a retry returns the original account. The database also refuses a second account or disbursement." |
| 8:40–9:10 | Code or test output (optional) | `docs/VERIFICATION.md` table, or the test run summary (566 passed) | "Every requirement traces to code, a test, and a live check." |
| 9:10–9:30 | Close | — | "Limitations: one API instance, add-on interest only, declared income trusted. They are in the design notes." |

## Before recording

- Pre-create Maria ₱400,000 / 24 → referred → Paolo recommends approve as
  requested (for the authority block at 5:20).
- Pre-create one Maria ₱150,000 case, accepted, signed and prepared by Marco
  (for the core-timeout retry at 7:40).
- Check every simulator is set to None at the start.
