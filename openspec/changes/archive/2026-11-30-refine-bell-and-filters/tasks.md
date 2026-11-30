# Tasks: refine-bell-and-filters

## Ground rules

Console only. Run the console's test, typecheck and lint after each group. Tests change with the wording delta and
are never loosened. Docs go in the same group as the behaviour.

## 1. Bell sentences and icons (D1, D2)

- [x] 1.1 `lib/notifications.ts`: `kind` and the sentences from D1, including the amount and the maker's name.
- [x] 1.2 `components/shell/notification-bell.tsx`: the icon by kind, the sentence, the reference under it, and a `w-96` panel.
- [x] 1.3 Tests:
  - `notifications.test.ts`:
    - `R1: an operator's bell lists bookings to prepare and to check` uses the exact sentences;
    - `R5: the maker is not asked to check their own booking` is unchanged in its counts, and Ella's entry names Marco as the maker;
    - `R1: officers and approvers see their own waiting work` checks the sentences;
    - `R1: each blocked approval gives its own reason` gives a sentence per reason;
    - the unknown-reason, exception (including `BOOKED`) and no-maker tests use the new sentences.

    Every sentence is checked with exact `toEqual`, never `toContain`. The `blocked()` and `odd()` fixtures gain `requested` and `recommendation`, rather than the code guarding against missing data.
  - `notification-bell.test.tsx`: the fixture gains `kind`, and the old `'PL-000000 · Maria Santos'` assertion becomes the exact sentence plus the reference. The link count, hrefs, "View all" and Escape checks are unchanged. An `svg` icon is present and `aria-hidden`.
- [x] 1.4 Docs: `docs/assumptions.md` A-87, and amend A-84's wording of what the bell lists.

## 2. Audit log filters on the console's Select (D3)

- [x] 2.1 `app/audit-log/filter-select.tsx`, and use it for User and Action in `page.tsx`.
- [x] 2.2 Tests in `audit-log-page.test.tsx`:
  - `B6: Test Admin filters the log in the console` and the unlisted-value test read the `Select` trigger (role `combobox`, name matcher `/^User\b/` and `/^Action\b/`, because the name now includes the current value) through `HTMLButtonElement.value`. This is a selector change, not a loosening: the values asserted stay exact.
  - new: `B6: the audit filters are the console's choice lists`: open User by keyboard, choose Rina Aquino, and assert the hidden `actor` input inside the filter form holds `rina.aquino`.

## 3. Verification

- [x] 3.1 Chrome: the bell for Ella, Jose and Paolo shows sentences and icons; the audit log's User and Action filters open the console's list and apply. Record in `verification.md`.
- [x] 3.2 `pnpm build && pnpm test` green; a line in `docs/ai-evidence-log.md`.

## 4. Review fixes (fresh-session review)

- [x] 4.1 The filters are keyed by their address value, so "Clear" (a soft navigation) resets them instead of keeping the old choice. Test `B6: after Clear the filters show their "any" choice again`, and the Clear check in the Chrome walk.
- [x] 4.2 The bell's icon test asserts the icon's own wrapper is `aria-hidden` (lucide already hides the svg, so the old check could not fail).
- [x] 4.3 Paolo's bell is walked and recorded.
- [x] 4.4 A filter the API refused is marked invalid on its choice list (`invalid`).
- [x] 4.5 The two extra notification tests carry the `R1:` prefix.

