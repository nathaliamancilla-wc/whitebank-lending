# Verification: add-booking

Manual walk for task 9.3, 2026-11-28, in Chrome, on the development database
after `pnpm db:migrate` (the `CreateBooking` migration; also reverted and
re-applied once to check `down`).

**Environment note.** The user's dev API on port 4000 (`node dist/main`,
started 18:28) was serving code from before this slice: `GET /simulators`
listed only three simulators. As in the previous slice, the walk ran on a
separate pair without touching the user's processes: the built API on port
4100 and a production console on port 3100 pointed at it. Both were stopped
afterwards by PID (ports 3000 and 4000 untouched), and the console was rebuilt
with its normal settings. **The user's dev API needs a restart** to serve this
slice.

Signing in as each demo user was done through the console's `/api` proxy with
the demo password shown on the sign-in page; case setup steps marked "proxy"
were sent the same way, every other step through the page.

## F1: Maria Santos, application to Disbursed

| # | Who | Step | Observed |
|---|---|---|---|
| 1 | Paolo Tan | Submit Maria Santos ₱150,000 / 24 / ₱85,000 (proxy) | 201, PL-000007, `APPROVED`; offer 15,000,000 centavos, grade A, 120 bp, interest 4,320,000, total 19,320,000 |
| 2 | Paolo Tan | Open PL-000007 | Offer section: ₱150,000.00, 24 months, "1.2% per month add-on (grade A)", interest ₱43,200.00, total ₱193,200.00; panel labelled "SIMULATED BORROWER ACTION" with "Accept offer and e-sign" and "Decline offer" |
| 3 | Paolo Tan | Click "Accept offer and e-sign" | Dialog "Record acceptance and e-signature?" naming the terms and "The case moves to Signed" |
| 4 | Paolo Tan | Click Cancel | Dialog closes; the API still has `APPROVED` with 2 history entries (nothing sent) |
| 5 | Paolo Tan | Click it again and confirm | Page shows Signed; "Accepted and e-signed by the borrower (simulated): envelope SIM-ENV-85977AC484 … recorded by Paolo Tan"; history adds `OFFER_ACCEPTED_AND_SIGNED` Approved → Signed; checklist shows three items "(passes)" |
| 6 | Marco Bautista | Bookings queue | Sections "Ready to prepare (1)" with PL-000007, Maria Santos, ₱150,000.00, "Signed"; "Awaiting check (0)"; "Exceptions (0)" |
| 7 | Marco Bautista | Open PL-000007; tick two of three checklist boxes | "Prepare booking" stays disabled |
| 8 | Marco Bautista | Tick the third box; click "Prepare booking" | Dialog "Prepare this booking?" saying another loan operations user must approve it |
| 9 | Marco Bautista | Confirm | Status "Pending booking check"; note "You prepared this booking. It is waiting for another loan operations user to check it."; no Approve or Reject button |
| 10 | Marco Bautista | `POST …/booking/approval` (proxy) | 403 "You prepared this booking, so another loan operations user must check it." |
| 11 | Ella Reyes | Open PL-000007; click "Approve booking" | Dialog "Approve and book this loan?" saying the simulated core creates the account and schedule, then disburses; "This cannot be undone." |
| 12 | Ella Reyes | Confirm | Status Disbursed. "Prepared by Marco Bautista … Approved by Ella Reyes …". Calls: "Booking succeeded · Ella Reyes · book-0d7a6d67-…" and "Disbursement succeeded · Ella Reyes · disburse-0d7a6d67-…". Loan account section labelled "From the simulated core and disbursement services": SIM-PL-C722C4D6AA, booked 2026-11-28, principal ₱150,000.00, interest ₱43,200.00 (1.2% per month, 24 months), total ₱193,200.00, "₱150,000.00 paid, reference SIM-DSB-2056E0F3BB", 24-row schedule starting 2026-12-28 at ₱8,050.00 |

## X2: core timeout, exception queue, retry with the same key

| # | Who | Step | Observed |
|---|---|---|---|
| 13 | Paolo, Marco | Maria Santos ₱100,001 / 7 (proxy): submitted, accepted, prepared by Marco | PL-000008, `APPROVED` (score 746, DTI 24.6%), then 200, 200 |
| 14 | Ella Reyes | "Simulator controls": set Core banking to "Timeout (no answer)" in the select | The page lists five simulators; the API reports `core=timeout`, the other four `none` |
| 15 | Ella Reyes | Open PL-000008; "Approve booking"; confirm | After about 3 seconds: status "Booking failed"; "Retry booking" button; call "Booking failed (no answer in time) · Ella Reyes · book-34b20bab-…"; history adds `BOOKING_FAILED` Pending booking check → Booking failed |
| 16 | Ella Reyes | Bookings queue | "Exceptions (1)": PL-000008, Maria Santos, ₱100,001.00, "Booking failed" |
| 17 | Ella Reyes | Core back to "none" (proxy); open PL-000008; "Retry booking"; confirm | Status Disbursed; account SIM-PL-632B0DE24A, total 10,840,108 centavos; row 1 1,428,585 + 120,001 = 1,548,586 (due 2026-12-28); row 7 1,428,590 + 120,002 = 1,548,592 (due 2027-06-28); calls: booking FAILED timeout, booking SUCCEEDED, disbursement SUCCEEDED, all by Ella |
| 18 | n/a | Development database | PL-000007 `DISBURSED`: 1 loan account, 1 disbursement, 2 attempts. PL-000008 `DISBURSED`: 1 loan account, 1 disbursement, 3 attempts |

## Fixed during the walk

- The "Simulator controls" page said the switches show "the decision's safe
  handling"; it now says "decisions, signatures and bookings" (copy only).

## Not walked in the browser (covered by automated tests)

Decline offer, reject booking with a reason, retry disbursement, and the
e-signature outage message are covered by the API e2e tests
(`loan-offers.e2e-spec.ts`, `loan-booking.e2e-spec.ts`) and the console tests
(`offer-section.test.tsx`, `booking-section.test.tsx`).
