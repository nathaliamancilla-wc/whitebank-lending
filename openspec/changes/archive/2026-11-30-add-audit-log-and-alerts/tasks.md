# Tasks: add-audit-log-and-alerts

## Ground rules

- This branch builds on `polish-case-ui`. Rebase it after that change merges.
- After each group:
  - API groups: run `pnpm --filter @whitebank/api test` and `test:e2e`.
  - Console groups: run `pnpm --filter @whitebank/backoffice test`.
  - Always: `typecheck` and `lint`, all green, with results shown before the next group.
- Existing tests keep their assertions except where a spec delta changes the pinned behaviour. Those are listed in
  proposal.md (Impact): six → nine applicants, the exact `offer` matches gaining the two installment fields, and the
  testing account's menu gaining "Audit log". Each such edit **adds** the new values; `toEqual` never becomes
  `objectContaining`. Each is named in its commit. No test is skipped, weakened or deleted.
- No new migration. Money only from `apps/api/src/common/money.ts`. No new colours.
- Docs change in the same group as the behaviour they describe.
- Interfaces first: each group starts with its types.

## 1. Applicants aged 19, 20 and 21 (D1)

- [x] 1.1 `apps/api/src/database/seed/applicants.ts`: add Kyla Mendoza `…6f07` (2007-06-18), Paul Villanueva `…6f08` (2006-05-03) and Ana Dizon `…6f09` (2005-03-15). Update the header note ("nine", ages hold until 10 February 2027, Lito's birthday) and the seed function's comment.
- [x] 1.2 `apps/api/src/simulators/simulated-data.ts`: add their profiles from design D1.
- [x] 1.3 Tests:
  - `seed.e2e-spec.ts` A1 expects 9 applicants (spec delta).
  - `applicants.e2e-spec.ts` A1 lists the nine names and ages 34, 27, 41, 67, 30, 38, 19, 20 and 21 on 2026-12-01.
  - `credit-decision.e2e-spec.ts`: `D2: applicants under 21 are knocked out before any score` (Kyla ₱30,000/12, Paul ₱50,000/12: AUTO_DECLINED, only AGE_OUT_OF_RANGE, score null).
  - `credit-decision.e2e-spec.ts`: `D3: an applicant aged exactly 21 is scored and approved` (Ana ₱60,000/12, income ₱40,000: 713, B, AUTO_APPROVED, the age rule passes).
- [x] 1.4 Docs:
  - `docs/domain.md` §4: rows for the three, with the expected outcomes. Note when Paul turns 21 (A-83).
  - README applicants line ("nine synthetic applicants").
  - `docs/assumptions.md` A-83.

## 2. Monthly installment on the offer (D2)

- [x] 2.1 `apps/api/src/offers/offer-terms.ts`: `offerInstallments(principal, interest, tenor)` using `addOnScheduleAmounts`. Unit test `B3: the estimated installments add up to the total`:
  - Maria 15000000/4320000/24 → 805000 and 805000.
  - Joel 12000000/6912000/36 → 525333 and 525345, where 35×monthly + last = 18912000.
- [x] 2.2 `apps/api/src/cases/case-booking.view.ts`: add `monthlyInstallmentCentavos` and `lastInstallmentCentavos` to `OfferView` and to both offer paths.
- [x] 2.3 e2e:
  - `loan-offers.e2e-spec.ts`: `B5: Maria's auto-approved case shows its offer` gains `monthlyInstallmentCentavos: 805000, lastInstallmentCentavos: 805000` in its exact `toEqual`. The two other exact `offer` matches (lines about 254 and 273) and `test/referrals.ts` `JOEL_COUNTER_OFFER` gain their values the same way.
  - `referral-approval.e2e-spec.ts` or `loan-offers.e2e-spec.ts`: `B3: the estimated installments add up to the total` (Joel's counter-offer, read before and after signing: 525333 and 525345, and 35×monthly + last = 18912000).
- [x] 2.4 Console:
  - `lib/cases.ts` `OfferView` gains both fields, optional (A-80).
  - `offer-section.tsx` adds the "Est. monthly installment" tile, with "last installment ₱X" when it differs, only when present.
  - Tests in `offer-section.test.tsx`:
    - `B5: the console shows the estimated monthly installment` (₱8,050.00, no "last" line);
    - Joel-like terms show "last installment ₱5,253.45";
    - an offer without the fields shows the other four tiles.
- [x] 2.5 Docs: `docs/assumptions.md` A-86; `docs/adr/001-money-and-interest.md` R8 amendment and status line (approved by Nathalia); `docs/domain.md` §7.

## 3. Audit log API (D3)

- [x] 3.1 Read `app.setup.ts` (the ValidationPipe options). Write `audit-log.query.ts` (the DTO from D3) and `audit-log.response.ts` (`AuditEntry`, `AuditLogResponse`).
- [x] 3.2 Write `audit-log.service.ts` (the keyset query from D3, read-only), `audit.controller.ts` (`@Get('audit-log') @Roles('TEST_ADMIN')`) and `audit.module.ts`, and register the module in the app module.
- [x] 3.3 `access-control.e2e-spec.ts`:
  - add `'GET /audit-log'` to the R6 known-route list;
  - add `/audit-log` to the 401 sweep;
  - update the "fourteen known routes" comment.
- [x] 3.4 New `apps/api/test/audit-log.e2e-spec.ts`:
  - `B6: the audit log lists every case's history, newest first`
  - `B6: the audit log matches the case's own history`
  - `R6: staff roles are refused the audit log` (officer, approver and operations each get 403 problem details with a request ID)
  - `R6: the audit log needs a session` (401)
  - `B6: filters narrow the log` (actor, action, caseReference)
  - `B6: paging walks the log without gaps or repeats` (limit 2, follow `nextBefore` until it is null; every entry exactly once)
  - `P4: an invalid filter is refused with a field error, never a 500` (limit 0, limit 101, before=abc, before of 20 digits, a caseReference of 30 digits, foo=1)
  - `B6: a filter that matches nothing is an empty page`
  - `B6: reading the audit log changes nothing` (the case and history counts are unchanged)
- [x] 3.5 Docs:
  - `docs/assumptions.md` A-85.
  - `docs/domain.md` §11: the compliance/audit role stays deferred, and the testing account has the audit log; the bell's live list is built, while push, e-mail and read state stay deferred.
  - AGENTS.md "Where to edit" row (commit scope `workflow`).

## 4. Audit log page (D4)

- [x] 4.1 `lib/audit-log.ts`:
  - types;
  - `auditQueryFrom(searchParams)`, which maps `case`, `actor`, `action` and `before` to the API query: it takes the first value of a `string[]`, drops empty values, and builds the query with `URLSearchParams` (D4);
  - the action options from `lib/history-labels.ts`.

  Unit tests.
- [x] 4.2 `app/audit-log/page.tsx`, `layout.tsx`, `loading.tsx` and `error.tsx`, following `app/simulators/`: a 403 redirects home, a 400 keeps the form with its field errors, and any other failure shows `LoadFailed` (D4). Add the filters form, the table, "Older entries" and "Newest", and the limit callout.
- [x] 4.3 `nav-config.ts`: Testing gets Simulator controls, Audit log (`ScrollText`) and All cases.
- [x] 4.4 Tests:
  - `B6: Test Admin reads the audit log in the console` (rows show the time, actor and role, a case link to `/cases/<id>`, the plain label and code, and from → to);
  - `B6: Test Admin filters the log in the console` (the page sends `actor=rina.aquino` to the API, and "Clear" links to `/audit-log`);
  - `U2: an audit log that cannot load says so plainly` (500 → LoadFailed with the request ID and no internals);
  - `R4: a staff user opening the audit log is sent to their queue` (403 → redirect);
  - `P4: a mistyped filter in the console shows its field error` (a 400 with an `errors` entry for `caseReference` → the form stays, the error shows by the Case filter, and there is no `LoadFailed`);
  - `R1: the testing account sees only testing tools` in `shell.test.tsx`: its exact menu `toEqual` gains "Audit log" (spec delta), and `docs/assumptions.md` A-68 is amended to match;
  - "Older entries" carries the filters and `before`.

## 5. Notification bell (D5)

- [x] 5.1 `lib/notifications.ts`: `waitingWorkFor` from D5. Unit tests:
  - `R1: an operator's bell lists bookings to prepare and to check`
  - `R5: the maker is not asked to check their own booking`
  - `R1: officers and approvers see their own waiting work` (a blocked approval shows its reason, e.g. "Above your approval authority")
  - exceptions map to "Retry needed";
  - an `AWAITING_CHECK` item with `preparedBy` null is listed as "Check booking".
- [x] 5.2 `components/staff-shell.tsx`: keep the queue items and pass `waitingWork` (`'unavailable'` when the queue could not be read, `null` for the testing account) through `shell-frame.tsx` to `topbar.tsx`.
- [x] 5.3 `components/shell/notification-bell.tsx` (client), from D5.
- [x] 5.4 Tests:
  - `R1: the bell links to the full queue and closes with Escape` (7 items: badge 7, five links, "View all", Escape closes and focus returns);
  - `U2: the bell is quiet when the queue cannot be read`;
  - `R1: the testing account has no bell`;
  - the bell's links open `/cases/<id>#booking` or `#referral`.
- [x] 5.5 Docs: `docs/assumptions.md` A-84, and the README testing-account and staff notes.

## 6. Verification

- [x] 6.1 Chrome walk against the local API:
  - Marco's and Ella's bells around a prepared booking;
  - Paolo's bell for a referral;
  - Jose's bell with an "Above your approval authority" entry;
  - Test Admin's audit log: filters, paging, and the case links;
  - Ana, Kyla and Paul decided;
  - the offer's monthly installment.

  Record it in `verification.md`.
- [x] 6.2 `pnpm build && pnpm test` green from the root, and a line in `docs/ai-evidence-log.md`.

## 7. Review fixes (fresh-session spec review and code review)

- [x] 7.1 Spec review, blocking: walk Paolo's bell (3 referrals, "Recommend a decision", each linking to its Referral review section) and record it in `verification.md`.
- [x] 7.2 Code review 1 / spec review 2: a blocked approval in the bell shows the approvals queue's reason (`APPROVAL_BLOCK_FLAG`), never a blanket "decline only"; the staff-console scenario says so. Test `R1: each blocked approval gives its own reason, as the approvals queue does`.
- [x] 7.3 Code review 2: the controller refuses query keys the DTO does not declare, including names like `constructor`, `toString`, `hasOwnProperty` and `__proto__`; the P4 scenario and e2e test cover them.
- [x] 7.4 Code review 3 and 4: a 400 whose errors name no filter on the page says the filters could not be applied, with the request ID; a filter value from the address that is not in a list stays selected. Tests for both.
- [x] 7.5 Code review 5: the bell sets `aria-controls` only while open, and tabbing out of the list closes it. Test.
- [x] 7.6 Code review 6 / spec review 4: shell tests `R1: the testing account has no bell` (its own test) and `R5: the shell does not ask the maker to check their own booking`.
- [x] 7.7 Spec review 3: the B6 audit test checks the exact case reference and request ID against the case's history; new test `B6: a page holds at most 50 entries unless a limit is given`.
- [x] 7.8 Spec review 5 and 6: the loan-offers delta keeps "SHALL be the terms stored when the borrower signed"; A-83 to A-86 in number order.
- [x] 7.9 Round 2 nits (code review, verifier run 3, spec review): a case that cannot be approved never reads "Approve or decline", even with a missing or unknown reason; Shift+Tab from the bell closes the open list; the default-limit test's loop is capped; stale wording in tasks.md and the design's patterns brought in line with the code.

