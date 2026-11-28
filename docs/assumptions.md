# Assumptions

Where the PRD and challenge brief are silent, this is what we assumed. Each one
goes into the design notes and should be defensible on Demo Day.

| # | Assumption | Why | Decided by |
|---|---|---|---|
| A-01 | Borrower acceptance and e-signature are simulated by a staff action labelled "Simulated borrower action" | The borrower app is out of scope (web staff console only) | Nathalia |
| A-02 | Interest is add-on (flat) per month by grade, A 1.2% / B 1.4% / C 1.6%, from the prototype | PRD gives no pricing; add-on is common for PH personal loans and reconciles exactly | Nathalia |
| A-03 | Final schedule row absorbs rounding remainders | Keeps totals exact and rows equal otherwise | Nathalia |
| A-04 | Two approvers: ₱1,000,000 and ₱200,000, grades A–C | With one ₱1M approver, the authority block could never trigger on a ₱500k-max product | Nathalia |
| A-05 | DTI > 40% refers; DTI > 60% is a knockout | Shows both rule types; the brief cites a DTI cap as a knockout, the prototype as a referral | Nathalia |
| A-06 | DTI uses the grade C (highest) rate for the proposed installment | DTI must be known before the score, which decides the grade | Claude proposed, confirmed by Nathalia |
| A-07 | Declared income is trusted; no income verification | Not in the challenge's required capabilities. The PRD has it (OCR LND-DOC-002, statement analysis LND-DOC-007, F2 step 5, F3), so it is listed as a deferral. Our F2 skips the bank-statement request; the officer recommends from data on file | Claude proposed, confirmed by Nathalia |
| A-08 | A referred case's automated recommendation is "approve as requested"; anything else is an override needing a reason | Scorecard v1 doesn't size loans | Claude proposed, confirmed by Nathalia |
| A-09 | Auto-decided cases cannot be overridden | Keeps the MVP to the referral path the brief describes | Claude proposed, confirmed by Nathalia |
| A-10 | Seeded Maria scores 746, not the PRD's illustrative 742 | Our scorecard is the source of truth | Claude proposed, confirmed by Nathalia |
| A-11 | No fees, no business-day calendar, due date clamped to month end | Not needed for F1/F2; listed as deferred | Claude proposed, confirmed by Nathalia |
| A-12 | Any loan operations user can check another's booking; nobody checks their own | Maker-checker by user ID, as the brief defines it | Claude proposed, confirmed by Nathalia |
| A-13 | Staff sessions last 1 hour, then the user signs in again; no refresh tokens | ADR-002 asks for a short expiry and the cookie can't be revoked early; 1 hour still fits a demo | Nathalia |
| A-14 | Sign-in is limited to 5 attempts per minute per username (no IP in the key); no account lockout. Known limitations, accepted for a synthetic-data demo: the usernames are listed on the sign-in page, so a script sending about 6 bad attempts a minute per username can keep any or every staff member locked out of sign-in indefinitely; while the demo password is shown on the same page, the limit adds little brute-force protection; there is no overall cap across usernames, so password spraying and CPU-heavy bcrypt load are possible. Production would add per-IP limits at a trusted edge proxy plus SSO/MFA. Re-confirmed after verification run 10 | Rate limiting stands in for lockout (deferred with SSO/MFA). An IP-based key was dropped because behind the console the browser's address can be spoofed (Next passes a client-supplied X-Forwarded-For through) | Nathalia |
| A-15 | API reachability is shown on the public sign-in page; the home page routes by session | The sign-in redirect would otherwise hide the existing reachability display (platform-health spec) | Nathalia |
| A-16 | All six seeded users share one demo password, set by environment variable and listed on the sign-in page | Synthetic data only; makes the demo and the panel's own testing easy | Claude proposed, confirmed by Nathalia |
| A-17 | The general API limit (100 requests per minute) counts per signed-in user per route. The health check and sign-out are exempt (cheap, touch no data). Signed-out requests to protected routes share a bucket per route but are refused with 401 anyway. Sign-in keeps its own per-username limit (A-14) | Behind the console every request comes from the console's IP, so an IP-keyed limit would let anyone lock all staff out. Amended after verification run 9: the first version put `/health` in a shared bucket, so anyone could make it return 429 and disable the sign-in form for everyone | Nathalia |
