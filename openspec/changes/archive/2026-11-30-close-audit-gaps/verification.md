# Verification: close-audit-gaps

29 Nov 2026, Manila time. The API was built from this branch and run on :4100
against the audit database `whitebank_lending_audit`. The console ran on
:3100 from a worktree of this branch, with `API_URL=http://localhost:4100`.
The dev servers (:3000, :4000) and the dev database were not touched.

## Live API (task 5.2)

Case `PL-000006` was referred with `BUREAU_UNAVAILABLE` while the bureau
simulator was set to `outage`. The bureau was then set back to `none`.

```
$ GET /cases/<PL-000006> as paolo.tan
{"reference":"PL-000006","status":"REFERRED","decision":{"outcome":"REFERRED","score":null,"reasons":["BUREAU_UNAVAILABLE"],"replay":{"identical":true}},"canDecideAgain":true}
$ POST /cases/<PL-000006>/decision/rerun as rina.aquino (wrong role)
  Not allowed HTTP 403
$ POST /cases/<PL-000006>/decision/rerun as paolo.tan
  HTTP 200
{"status":"APPROVED","decision":{"outcome":"AUTO_APPROVED","score":746,"grade":"A","replay":{"identical":true}},
 "earlierDecisions":[{"outcome":"REFERRED","reasons":["BUREAU_UNAVAILABLE"],"decidedAt":"2026-11-29T15:23:38.720Z"}],
 "offer":{"amountCentavos":15000000,"tenorMonths":24,"monthlyRateBp":120},
 "lastHistory":"DECISION_RERUN_AUTO_APPROVED REFERRED->APPROVED by Paolo Tan"}
$ POST /cases/<PL-000006>/decision/rerun again as paolo.tan
  409 "This case can be decided again only while it is referred because a provider was unavailable, before any recommendation."
$ psql: decision records for PL-000006, oldest first
  REFERRED|-|BUREAU_UNAVAILABLE
  AUTO_APPROVED|746|
```

`GET /cases/:id` on all 12 audit cases (PL-000001 to PL-000012) returned
`replay.identical=true`. Only PL-000006 has an earlier decision.

## Browser walk (task 5.3)

Done in Chrome, on the :3100 console, signed in as Paolo Tan:

1. `PL-000013` was created through the API during a bureau outage, then the
   bureau was set back to `none`. The Next action panel said "A provider was
   unavailable when this case was decided. Decide the case again once it is
   back, or recommend decline." The decision card showed "Replay check:
   identical".
2. The referral card showed the warn callout and a "Decide again" button.
   Clicking it opened the confirm dialog "Decide this case again?". Nothing
   was sent until confirm.
3. After confirming:
   - The toast said "Decided again. The case shows its new decision."
   - The status became Approved, with "Auto-approved. Score 746 (grade A)".
   - The replay check said identical, and "Earlier decisions" was listed.
   - The history had a third entry, "Decided again after a provider
     outage: auto-approved" (`DECISION_RERUN_AUTO_APPROVED`, Referred →
     Approved).
   - Next action: record the borrower's answer to the offer.
4. The F2 case `PL-000003` (Joel Reyes, created earlier through the API)
   rendered end to end:
   - referred at 612 (C), with the replay check;
   - the counter-offer ₱120,000 / 36 with its override reason, approved by
     Jose Santos;
   - the offer at 1.6%, interest ₱69,120.00, e-signed;
   - booking prepared by Ella Reyes and approved by Marco Bautista;
   - account `SIM-PL-1A7F96AF56`, rows 1–35 at ₱5,253.33 and row 36 at
     ₱5,253.45, total ₱189,120.00;
   - 8 history entries.

Not done in this walk:
- Clicking F1 and F2 through every role in the browser. Those steps were
  checked through the API in docs/VERIFICATION.md §3, and by the e2e and
  console tests.
- Observation: the decline-only callout ("This case has no approvable grade
  (A–C), so it can only be declined") still shows under "Decide again" on an
  outage referral. It is accurate until the case is decided again, but it
  reads abruptly. A wording follow-up is noted, not changed.
