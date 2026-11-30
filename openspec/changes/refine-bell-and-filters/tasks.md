# Tasks: refine-bell-and-filters

## Ground rules

Console only. Run the console's test, typecheck and lint after each group. Tests change with the wording delta and
are never loosened. Docs go in the same group as the behaviour.

## 1. Bell sentences and icons (D1, D2)

- [ ] 1.1 `lib/notifications.ts`: `kind` and the sentences from D1, including the amount and the maker's name.
- [ ] 1.2 `components/shell/notification-bell.tsx`: the icon by kind, the sentence, the reference under it, and a `w-96` panel.
- [ ] 1.3 Tests:
  - `notifications.test.ts`:
    - `R1: an operator's bell lists bookings to prepare and to check` uses the exact sentences;
    - `R5: the maker is not asked to check their own booking` is unchanged in its counts, and Ella's entry names Marco as the maker;
    - `R1: officers and approvers see their own waiting work` checks the sentences;
    - `R1: each blocked approval gives its own reason` gives a sentence per reason;
    - the unknown-reason, exception (including `BOOKED`) and no-maker tests use the new sentences.

    Every sentence is checked with exact `toEqual`, never `toContain`. The `blocked()` and `odd()` fixtures gain `requested` and `recommendation`, rather than the code guarding against missing data.
  - `notification-bell.test.tsx`: the fixture gains `kind`, and the old `'PL-000000 · Maria Santos'` assertion becomes the exact sentence plus the reference. The link count, hrefs, "View all" and Escape checks are unchanged. An `svg` icon is present and `aria-hidden`.
- [ ] 1.4 Docs: `docs/assumptions.md` A-87, and amend A-84's wording of what the bell lists.

## 2. Audit log filters on the console's Select (D3)

- [ ] 2.1 `app/audit-log/filter-select.tsx`, and use it for User and Action in `page.tsx`.
- [ ] 2.2 Tests in `audit-log-page.test.tsx`:
  - `B6: Test Admin filters the log in the console` and the unlisted-value test read the `Select` trigger (role `combobox`, name matcher `/^User\b/` and `/^Action\b/`, because the name now includes the current value) through `HTMLButtonElement.value`. This is a selector change, not a loosening: the values asserted stay exact.
  - new: `B6: the audit filters are the console's choice lists`: open User by keyboard, choose Rina Aquino, and assert the hidden `actor` input inside the filter form holds `rina.aquino`.

## 3. Verification

- [ ] 3.1 Chrome: the bell for Ella, Jose and Paolo shows sentences and icons; the audit log's User and Action filters open the console's list and apply. Record in `verification.md`.
- [ ] 3.2 `pnpm build && pnpm test` green; a line in `docs/ai-evidence-log.md`.
