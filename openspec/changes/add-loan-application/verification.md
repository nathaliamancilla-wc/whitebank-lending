# Verification: add-loan-application

Manual walk for task 9.3, 2026-11-28, Chrome against the local console
(http://localhost:3000) and API (http://localhost:4000). Both were already
running in watch mode from the current branch; `pnpm db:reset` first, so the
database held only the six staff users and six synthetic applicants. Demo
credentials from the sign-in page. A GIF of the walk was saved by the browser
as `slice2_loan_application_walk.gif` (Downloads).

| # | Step | Observed |
|---|---|---|
| 1 | Sign in as `paolo.tan` | Lands on Referred cases; header shows Referrals, My applications, New application, "Paolo Tan · Loan officer" |
| 2 | New application: Maria Santos, ₱600,000, 24 months, income left empty, Submit | "Amount must be between ₱20,000 and ₱500,000, in whole pesos." under Amount and "Declared monthly income must be between ₱1 and ₱10,000,000, in whole pesos." under income; "Synthetic data: demo applicants only" under the applicant; no request sent |
| 3 | Database after step 2 | `loan_case` 0 rows, `case_history` 0 rows: nothing saved |
| 4 | Change amount to 150,000 and income to 85,000, Submit | Opens `/cases/<id>`: PL-000001, Submitted, Maria Santos (born 1992-05-14), ₱150,000.00, 24 months, ₱85,000.00, Personal loan PL (v1), created by Paolo Tan; history: one row, Paolo Tan (Loan officer), APPLICATION_SUBMITTED, Submitted; synthetic-data label shown |
| 5 | Reload the case page | Same reference, status, fields and single history row |
| 6 | My applications | One row: PL-000001, Maria Santos, ₱150,000.00, 24 months, Submitted, link to the case |
| 7 | From the page, `fetch('/api/cases')` three times with `Idempotency-Key: manual-walk-0001` (Joel Reyes ₱200,000 / 36), the third with ₱120,000; then a fourth with a new key and tenor 37 | 201 PL-000002; 200 PL-000002, same ID; 422 "This Idempotency-Key was already used for a different application."; 400 with `tenorMonths` "Tenor must be between 6 and 36 months, in whole months." The console proxy forwards the header |
| 8 | Sign out; sign in as `andrea.lim`; open PL-000001's URL | "Case not found. It does not exist, or your role does not allow you to see it."; no case data on the page |
| 9 | Sign out; sign in as `rina.aquino`; open PL-000001's URL | Same "Case not found" page; header shows no application links |
| 10 | As Rina, open `/cases/new` | "Your role does not allow this action."; no form |
| 11 | Database at the end | 2 cases (PL-000001 from the form, PL-000002 from step 7, once despite three requests), 2 history rows |

Not checked by hand: the warn log line for Andrea's and Rina's refused reads
goes to the API's own terminal, which this session could not read; it is
covered by the e2e test `R6: refused case read is traceable`.
