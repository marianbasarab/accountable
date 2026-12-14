# Plan: the books

This plan turns the books intent, and the spec already updated on this branch, into build work: which files change, in what order, what could go wrong and how we'll know it works. Ids such as J12 and B23 are the spec's requirements. The intent wins over the spec, and the spec wins over this plan. If the build shows the spec is wrong, fix the spec in the same change and say so in `docs/STATUS.md`.

The plan ends with the build. ui-check, the review and `docs/IMPROVE.md` come after it, and so does the walk on Supabase. The work is written as a list of changes and tests, and no code is part of it. Commits are the project owner's.

There's no new dependency. The books are three tables, a handful of functions and four read-only routes, in SQLAlchemy Core, FastAPI and Alembic as the other areas are. The Accounting pages are static text in React, with Radix's dropdown menu, which the menu already uses.

## What the parts agree on

**Tables, between the migration, the tables file and the tests**

- `accounts`: `id`, `created_at`, `code` (unique text), `name`, `type`, `normal_side`. The twelve rows of J2 are added by migration `0012`.
- `journal_entries`: `id`, `created_at`, `entry_date`, `kind`, `source_type`, `source_id`, `document_type`, `document_id`, `reverses_id` (foreign key to itself, unique), `created_by` (foreign key to users). No `updated_at`.
- `journal_lines`: `id`, `entry_id`, `account_id`, `debit_cents`, `credit_cents`, both `BigInteger`, with a check that exactly one is more than 0 and the other is 0.
- The indexes are the ones listed in `backend.md`. The tables have no delete rule: `journal_lines.entry_id` is deleted only by the clearing commands, which delete the lines before the entries.

**Posting, between `books/posting.py` and the areas that call it**

- `Line(account, debit_cents, credit_cents)` and `Entry(on, kind, source_type, source_id, document_type, document_id, lines)`, plain values with no other area's types. `account` is a code from `books/accounts.py`.
- `post(conn, entry, user, now)` leaves out lines of $0, returns `None` for an entry with none, refuses one whose debits and credits differ, and writes the entry and its lines. `post_many(conn, entries, user_for, now)` does the same for a list in two inserts, for the sample data, the limits and the migration's tests.
- `live(conn, source_type, source_id)` returns a record's live entries in one query: the entries with no reversal pointing at them that aren't reversals themselves. Each comes with its lines, so a caller can tell the bill's entry from its paid one by the accounts it touches.
- `reverse(conn, entry_id, kind, user, now)` writes the same lines on the opposite sides, with the same date, source and document, and `reverses_id` set. An entry already reversed is refused with a `ValueError`, which no route can reach, so a bug shows as a failed test, not as a quiet double reversal.
- Each area builds its entries with a small function of its own in its own `ledger.py`: `invoices/ledger.py`, `bills/ledger.py` and `company/ledger.py`. Each holds the table in J's "What posts" for its events, as plain values, and imports `books/` and its own tables, so the books never learn what an invoice is.
- `bills/ledger.py` has `sync(conn, bill_before, bill_after, user, now)`, which implements J12: it compares what each of the bill's two entries carries, reverses and posts what changed, and does nothing when nothing did. `add`, `delete` and mark paid and unpaid are all calls of it with a missing before or after, so there's one rule, not four.

**API, between the backend and the tests**

- The four routes and their parameters are in `backend.md`. Replies: `accounts` is a list of `{code, name, type, normal_side}`. `balances` is `{on, accounts: [{code, name, type, normal_side, debit_cents, credit_cents, balance_cents}]}`. `monthly` is `{from, to, months: [{month, accounts: [{code, debit_cents, credit_cents, movement_cents}]}]}`. `entries` is `{count, entries: [{id, date, kind, reverses_id, source_type, source_id, link, created_by, created_at, lines: [{code, name, debit_cents, credit_cents}]}]}`.
- Every sum is a string of digits, through `api.CentsSum`, with a minus sign in front of one below zero. The ledger's own `Cash today` in tests is `balances` for today's date.
- `link` is `/invoices/{document_id}` or `/bills/{document_id}`, built from `document_type`, or null for the opening balance.

**Frontend, between files**

- `accounting/links.ts` exports `ACCOUNTING_LINKS`, the four `{to, label}` in the order of J25. `App.tsx` gives them to `Shell`, which gives them to `UserMenu`, so `components/` names no `accounting/` path of its own, as it names no section's.
- `accounting/ComingSoonPage.tsx` takes `title` and `children`, the page's words, and draws the heading, the chip and the panel from `PageHeader` and `Chip`. The four pages in `accounting/pages/` are each that component with their words from J26.
- No new color token: the chip uses the tokens the Draft chip uses. `colors.test.ts` keeps it honest.

## Files that change

### Docs

| File | Change |
|---|---|
| `docs/spec.md`, `docs/specs/*.md` | Already updated on this branch, including `books.md` and the Decisions in the intent. The build adds whatever else it settles |
| `docs/STATUS.md` | The books added to what's done, at the end, replacing the "The books: spec" note. The run instructions mention the Accounting pages in the menu. The clearing SQL already has the journal tables, and the build checks it still runs against the real tables |

### Backend: new files

| File | What it holds |
|---|---|
| `backend/accountable/books/__init__.py` | Empty |
| `backend/accountable/books/tables.py` | `accounts`, `journal_entries`, `journal_lines`, as agreed above |
| `backend/accountable/books/accounts.py` | The chart: the twelve accounts as constants, `expense_for(category)` for the six bill categories, and each account's normal side. The one place codes are written |
| `backend/accountable/books/posting.py` | `Line`, `Entry`, `post`, `post_many`, `live` and `reverse`, as agreed above |
| `backend/accountable/books/schemas.py` | The four routes' reply models and `FIELD_MESSAGES` for `on`, `from`, `to`, `month` and `limit` |
| `backend/accountable/books/router.py` | `GET /books/accounts`, `/books/balances`, `/books/monthly` and `/books/entries`, and their queries, with today from `api.Today`. Nothing that writes |
| `backend/accountable/invoices/ledger.py` | The invoice's entries: issuing, and the payment's. Voiding and deleting a payment call `reverse` |
| `backend/accountable/bills/ledger.py` | The bill's two entries and `sync` (J11, J12) |
| `backend/accountable/company/ledger.py` | The opening balance's entry and its change (J13) |
| `backend/accountable/migrations/versions/0012_books.py` | Makes the three tables, with row-level security on Postgres as `0009` does, adds the twelve accounts, and posts the entries for every record that exists (J15). It reads the invoices, payments, bills and settings through its own `sa.table` definitions, never the areas' modules, and writes the lines in bulk. Its downgrade drops the three tables |

### Backend: existing files

| File | Change |
|---|---|
| `backend/accountable/main.py` | The books' `Area`, with its router and messages, after the cash flow's |
| `backend/accountable/migrations/env.py` | Imports `books.tables` |
| `backend/accountable/invoices/routers/invoices.py` | `_issue` posts the issue entry after the figures are stored, in the same transaction. `void_invoice` reverses it |
| `backend/accountable/invoices/routers/payments.py` | `record_payment` posts the payment's entry. `delete_payment` takes `CurrentUser` and `Now`, reads the payment before it's deleted, and reverses its entry |
| `backend/accountable/bills/router.py` | `add_bill` and `edit_bill` call `sync` after the write, inside the transaction, with the bill before and after. `delete_bill` takes `CurrentUser` and `Now`, and syncs to nothing before deleting |
| `backend/accountable/company/router.py` | `save_settings` compares the opening balance before and after and posts or reverses (J13), in the transaction that writes the settings |
| `backend/accountable/invoices/sample_data.py`, `bills/sample_data.py`, `company/sample_data.py` | Each posts its sample records' entries through `post_many`, as the routes would (J17), with the sample void invoice's reversal. The people on them follow `sample.py`'s rule |
| `backend/accountable/cli.py` | Imports `books.tables`. `KEPT` gains `accounts`. The wipe reaches the lines before the entries by the foreign keys' order, as it does for the others. `empty` posts the opening balance's entry again after the wipe (J18) |

### Frontend: new files

| File | What it holds |
|---|---|
| `frontend/src/accounting/links.ts` | `ACCOUNTING_LINKS`, as agreed above |
| `frontend/src/accounting/ComingSoonPage.tsx` | The title, the "Coming soon" chip and the panel with the page's words (J26, J27) |
| `frontend/src/accounting/pages/ProfitAndLoss.tsx`, `BalanceSheet.tsx`, `Journal.tsx`, `AgedBalances.tsx` | Each page's sentence, from J26, in `ComingSoonPage` |
| `frontend/src/accounting/AccountingPages.test.tsx` | Below, under Proof |

### Frontend: existing files

| File | Change |
|---|---|
| `frontend/src/App.tsx` | The four routes and `/accounting` redirecting to Profit and loss, and the links handed to `Shell` |
| `frontend/src/components/Shell.tsx` | Takes `accountingLinks` and hands them to `UserMenu` |
| `frontend/src/components/UserMenu.tsx` | An "Accounting" group of four menu items between the theme and Company settings, each navigating to its link, with no icons (J25) |

### Tests: new files

| File | What it holds |
|---|---|
| `backend/tests/test_books.py` | The postings, reversals and their rules, as listed under Proof |
| `backend/tests/test_books_checks.py` | The four checks of J19, written once, in a file no later change may edit |
| `backend/tests/test_books_reports.py` | The three read routes and the accounts, as listed under Proof |
| `e2e/accounting.spec.ts` | The menu, the four pages, and the books after changes through the API, as listed under Proof |

### Tests: existing files

These state something this change alters, found by searching every test, not only the areas' own:

| File | Change |
|---|---|
| `backend/tests/test_layout.py` | `AREAS` at line 40 gains `books`, so the list is `bills, books, cashflow, company, crm, invoices, products, quotes`. `books/` imports only the top level, any area may import it, and `cashflow/` may not |
| `backend/tests/test_migrations.py` | An upgrade from `0011` posts the entries for a database with records, and the comparison with `books/tables.py` takes in the three tables by itself. Offline Postgres gives `BIGINT` cents, row-level security on the three tables, and the unique `reverses_id` |
| `backend/tests/test_cli.py` | The wipe test names `accounts` among what stays, and every other table, journal lines and entries included, is wiped. Seed puts the books back and empty leaves only the opening balance's entry. The counts in the question don't include entries |
| `backend/tests/test_sample_data.py` | The sample data's entries (J17), including the void invoice's reversal, and the four checks on each seeding day. `company_samples.fill` and the other fills are called as before |
| `backend/tests/test_every_route.py` | `test_the_routes_were_found` names the four books' routes. A write to any of them gets a 405 |
| `backend/tests/test_invoices.py`, `test_payments.py`, `test_bills.py`, `test_company_settings.py` | Their `delete` and save helpers are unchanged, but each gains one case per event that its entries are there, balanced and dated as J7 to J13 say. Nothing already asserted changes, which the build confirms by running them first |
| `backend/tests/test_money.py`, `test_cash_flow.py` | Unchanged, run as the proof that posting changed no figure the other areas show |
| `backend/tests/limits_data.py`, `backend/tests/test_limits.py` | The limits' invoices, payments and bills post their entries through `post_many`, and the books' three reads join the 200ms reads with a cap on reads |
| `frontend/src/components/UserMenu.test.tsx` | The menu's items are now Profit and loss, Balance sheet, Journal, Aged balances, Company settings and Sign out, in that order, with the Accounting group between Theme and Company settings, and each link navigates and closes the menu |
| `frontend/src/components/Shell.test.tsx` | The top bar still has nine links and none is current on an accounting address |
| `frontend/src/App.test.tsx` | The four addresses, `/accounting` redirecting, and no request to the backend from them |
| `frontend/src/main.test.tsx` | Unchanged unless it counts the menu's items, which the build checks |
| `e2e/menu.spec.ts` | Line 106's list of menu items gains the four, in order. The keyboard test walks Accounting's links too |
| `e2e/data.spec.ts` | After seed, each of the balances through the API is non-zero where it should be and the four checks hold. After empty, only Cash and Owner's equity have entries, from the opening balance |
| `e2e/helpers.ts` | Small helpers to read `/api/books/balances` and `/api/books/entries`, and to add and pay a bill and record a payment through the API, as `addQuote` and `setOpeningBalance` do |
| `e2e/stress.spec.ts` | The books' three reads join the 200ms reads at the Q1 limits, the median of five |
| `e2e/security.spec.ts` | `/api/books/*` refuses a request with no token like every route |

The top bar's links aren't a tenth section, so none of the five test files that count them changes, and `quality.spec.ts`'s one-line top bar at 1280px holds as it is. `test_every_route.py` takes the books' routes from the app's own list.

## Order of work

Six phases. Each ends with `npm run check:quick` passing, and Phase 6 ends with `npm run check`. Each new test is seen to fail once, by breaking your own copy of the code it covers and then putting your copy back, never through git. Any by-hand look at the app runs on a temporary database through `ACCOUNTABLE_DB`, and every server started is stopped by its own process id, with its ports checked free.

Before any code, run the existing backend tests that touch invoices, payments, bills and settings, and the cash flow's, so a failure later is known to be new.

### Phase 1: the tables, the chart and posting

1. `books/tables.py` and `books/accounts.py`, then migration `0012` with only the tables and the twelve accounts, `migrations/env.py`, `main.py`'s empty `Area` and `test_layout.py`.
2. `books/posting.py` with `test_books.py`'s cases for the pure rules: a balanced entry written, an unbalanced one refused with nothing written, zero lines left out, an entry of nothing not posted, a reversal's lines, date and link, a second reversal refused, and `post_many`.
3. `test_migrations.py`'s comparison and offline Postgres cases for the three tables.

Done when `npm run check:quick` passes.

### Phase 2: posting from the routes

1. `invoices/ledger.py`, then issuing, voiding, recording a payment and deleting one, with their cases in `test_books.py`.
2. `bills/ledger.py` and `sync`, then add, edit, mark paid and unpaid, and delete, with their cases, the many ways J12 can go in particular.
3. `company/ledger.py` and `save_settings`, with the opening balance's cases.
4. `test_books_checks.py`: the four checks, each run on the sample data's lifecycle of changes, as listed under Proof. Each check is seen to fail by posting a wrong amount in a copy of the ledger file.

Done when `npm run check:quick` passes, including the existing invoice, payment, bill, settings, money and cash flow tests with no change to what they assert.

### Phase 3: the migration's backfill, the sample data and the commands

1. The backfill in `0012`, as J15 says, with its tests in `test_migrations.py` on a database at `0011` with records of every kind, and the test that it gives the same lines as posting each event through the app (J16).
2. The sample data's entries (J17), with `test_sample_data.py`, then `cli.py`, with `test_cli.py`. Seed a temporary database and read the four checks and the books' Cash today against the cash flow's, on seeding days at the start, middle and end of a month (J20).
3. `limits_data.py`. Check how long seeding the sample data and the limits take now, because every test that seeds pays for it (Risk 3).

Done when `npm run check:quick` passes.

### Phase 4: the routes for reports

1. `books/schemas.py` and `books/router.py`, then `main.py`'s routes and messages, with `test_books_reports.py`.
2. `test_every_route.py` and `test_limits.py`, with the reads counted.

Done when `npm run check:quick` passes.

### Phase 5: the Accounting pages

1. `accounting/links.ts`, `ComingSoonPage.tsx` and the four pages, with `AccountingPages.test.tsx`.
2. `UserMenu.tsx`, `Shell.tsx` and `App.tsx`, with the changed `UserMenu`, `Shell` and `App` tests. Take the app up on a temporary database and look at the four pages and the open menu in light and dark mode by hand. ui-check does the real look later.

Done when `npm run check:quick` passes.

### Phase 6: end to end, and finish

1. `e2e/helpers.ts`, then `e2e/accounting.spec.ts`.
2. The changes to the other end-to-end specs listed above.
3. Anything the build settled, in the spec files. Then `docs/STATUS.md`, including the clearing SQL run against a copy of the tables.
4. Run `npm run check` until it passes, and read its list of unit tests that took a second or more.

That's the end of this plan. ui-check, the review and `docs/IMPROVE.md` follow.

## Risks

Most damaging first.

1. **The owner's records, or the team's.** Migration `0012` runs on whatever database the app starts on, and nothing takes it back. It adds tables and posts rows, and changes no existing row, so a bug in it can only write wrong or missing entries, never lose a record, but every later check would then fail on that database. The backfill is tested on a database with every kind of record, and its lines are compared with the app's own posting (J16). The build never runs the app against `data/accountable.db`, only a temporary database, and the Supabase walk is the owner's.
2. **A record and its entry drifting apart** (success criteria 2 and 3). Every route that changes money has to post in its own transaction, and a route that's missed shows only in the four checks. `test_books_checks.py` runs them after every kind of change, including the unusual ones: a bill changed while paid, one added already paid, a paid date moved, an opening balance moved to another day or below zero, and a payment deleted before a void. Bills' `sync` is one rule for add, edit, mark paid, mark unpaid and delete, so there's one place to get J12 wrong, not five. The cash flow and money tests run unchanged as the proof that nothing else moved.
3. **Slow tests.** Every test that seeds the sample data now posts about 200 entries more, and a test that adds records posts for each. Entries are posted in bulk for the sample data and the limits, with two inserts, not one per record, and a route's own posting is two or three small writes. If the seed's time grows, it's measured at the end of Phase 3, before the rest depends on it. Every unit test must still run in under a second on this computer, the slow list at the end of each `npm test` shows any that don't, and the plan doesn't loosen a rule to get there.
4. **Reversals dated wrong, and months that move.** A reversal takes the date of the entry it reverses, never today, and a test fixes today to a later day to show it. A deleted payment, a voided invoice, a changed bill and a changed opening balance each have a test that the month of the old entry nets to zero and the month the change was made is untouched.
5. **Cash that disagrees with the cash flow** (success criterion 4). The cash flow counts the opening balance and payments and paid bills from its day, and the ledger counts every entry up to today. They agree on the sample data on every seeding day, which a test proves, and differ if a payment predates the opening balance, which a test pins as the documented difference (J20). A sample opening balance dated after a sample payment would break criterion 4, so the test also fixes the seeding days at a month's start and end.
6. **The layout rule slipping.** Invoices, bills and company now import `books/`. `books/` must import no area, so a plain-values API: posting takes codes and cents, and each area's `ledger.py` holds what its events mean. `test_layout.py` holds `books/` to the top level, and `cashflow/` to not importing it. On the frontend, `components/` names no `accounting/` path, and `layout.test.ts` still holds.
7. **The write lock and two saves at once.** Posting runs inside the transaction under the lock, so two payments at once post two entries and both stay balanced. A test records twenty at once and runs the checks. A reversal's unique `reverses_id` stops a double reversal at the database even if a bug gets past the code.
8. **Deleting what's meant to stay.** `cli.py` wipes by the metadata, so a new table is wiped unless it's in `KEPT`. `accounts` goes in `KEPT`, or `seed` would leave the books with no chart, and a test says the chart survives. The Supabase clearing SQL leaves `accounts` out of its `truncate` for the same reason. A test searches the backend for code that updates or deletes a row of the books, so a later change can't add one by accident (J4).
9. **Sums past 2^53 cents.** A sum of entries can pass what the browser holds exactly, so every sum travels as digits, from the same `CentsSum` as the cash flow, and a test sends one past 2^53. The Accounting pages read no figure yet, so no screen can show a wrong one.
10. **The menu.** The menu grows by a label and four items, so its keyboard order, its focus after closing and the e2e test's list of items change, and the pages must open on the right address after a reload, including `/accounting`. Radix's dropdown gives the arrow keys, Enter and Space, and the test uses them. A top bar link must not be marked on an accounting address, which `NavLink` does by itself because no section's address matches, and a test pins it.
11. **Spec claims that no test tries.** The spec says nothing deletes an entry but the two commands, entries carry who made the change from the token and never the request, every bill save posts only what changed, zero lines are never written, and the three reads are 200ms in a few round trips. Each has a test below. All phases.
12. **A bug found in the four checks later.** Their file may not be edited by a later change, so they're written carefully once: each reads the records and the books separately, through the tables, not through the posting code they check, so the posting can't make a wrong answer look right. Phase 2.

## Proof

`npm run check` runs everything below and fails if anything fails. The existing tests must still pass, with only the changes listed under [Tests: existing files](#tests-existing-files).

The intent's success criteria:

1. `npm run check` passes, at the end of Phase 6.
2. Every invoice issued, payment, void, bill, bill paid and opening balance has exactly the entries in the spec, and a reversal cancels its entry exactly: `test_books.py`, each line checked in cents.
3. Receivable matches the invoices, Payable matches the bills, and the books balance, on the sample data and after every kind of change: `test_books_checks.py`, then `e2e/accounting.spec.ts` through the running app.
4. On a fresh copy, the ledger's Cash today equals the cash flow's: a backend test on the sample data, and `e2e/accounting.spec.ts` against the dashboard's figure.
5. The Accounting section is in the menu with its four pages, each saying what's coming: `AccountingPages.test.tsx`, `UserMenu.test.tsx` and `e2e/accounting.spec.ts`, then by hand at ui-check.

### Unit tests: backend (pytest)

| File | What it proves | Requirements |
|---|---|---|
| `test_books.py` (new) | Posting: a balanced entry written, an unbalanced one refused with nothing written, $0 lines left out, an entry of nothing not posted, an entry reversed at most once, a reversal's lines swapped, its date the entry's own with today fixed to a later day, and its link back. Each entry's kind, source, link and person from the token, whatever the request says | J3 to J6 |
| `test_books.py` | Invoices: issuing posts three lines on the issue date, two at 0% tax, with a draft, a saved draft and a deleted draft posting nothing. Voiding reverses it, and the invoice's lines cancel. A payment posts Cash and Receivable on its date, and deleting it reverses it, dated as the payment was. A refused payment posts nothing. Twenty payments at once all post, balanced | J7 to J9, J14 |
| `test_books.py` | Bills: each of the six categories debits its own account at amount plus tax, on the bill date. Added already paid has both entries. Marked paid, unpaid, and paid again with a new date. A changed total, category, bill date and paid date each reverse and post only what they carry. A changed note, due date, supplier and bill number post nothing. A bill of $0.00 posts nothing. A paid bill's delete reverses both, each dated as it was, and an unpaid one's only the bill's. A refused save posts nothing | J10 to J12, J14 |
| `test_books.py` | The opening balance: set, changed in amount, moved to another date, set below zero (debiting Owner's equity), set to $0.00 and cleared. A save of other settings posts nothing. A refused save posts nothing | J13, J14 |
| `test_books.py` | No code outside the two clearing commands and the migration deletes or updates a row of the books, and no route writes to them, each answering 405 | J2, J4, J18 |
| `test_books_checks.py` (new) | The four checks, each run on the sample data and after every kind of change in the table in `books.md`: every entry balances, the books as a whole balance, Receivable equals the invoices' owed, Payable equals the unpaid bills. They read the records and the books through the tables themselves | J19 |
| `test_books_reports.py` (new) | `accounts` in order. A balance on a date counting entries up to and including it, on the day before an entry and on its day, whenever posted, each account on its normal side, one account below zero, one account by code, an unknown code a 404, a bad date a 422. Months with zeros across the turn of a year, 121 months and `to` before `from` a 422, and the default 12. Entries newest first, paged, filtered by account, dates and record, each with its link, a reversal naming its entry, a deleted bill's and payment's entries still read. Sums past 2^53 as exact digits | J21 to J24 |
| `test_books_reports.py` | The ledger's Cash on today's date equals the cash flow's Cash today on the sample data, seeded on the 1st, the 15th and the last day of a month, and differs by exactly the amount when a payment predates the opening balance | J20 |
| `test_migrations.py` | `0012` on a database at `0011` with draft, issued, void and paid invoices, payments, unpaid and paid bills, and an opening balance: the twelve accounts, each record's entries on its event's date by the right person, the void invoice's reversal, and the four checks holding. The same lines as posting the events through the app. On an empty database, the accounts and no entries. Offline Postgres: cents are `BIGINT`, row-level security is on, `reverses_id` is unique, and the downgrade drops the three tables | J15, J16, Data model |
| `test_sample_data.py` | Every sample invoice, payment, bill, paid bill and the void invoice's reversal has its entries, and the opening balance has its own. The four checks hold, on each seeding day | J17, M3 |
| `test_cli.py` | The wipe leaves `accounts`, deletes lines and entries, and reaches every table. Seed rebuilds the books after changes. Empty leaves only the opening balance's entry, which matches the settings. The question's counts don't include entries | J18, C4 |
| `test_layout.py` | `books/` is an area that imports only the top level, any area may import it, and `cashflow/` doesn't | Layout rules |
| `test_every_route.py` | The four routes refuse no token, an expired one, another key and a NUL in a date, and a write to any answers 405 | Security, U7 |
| `test_limits.py` | The three reads at the Q1 limits within 200ms, in a few reads of the database however many entries there are | Q1, J24 |
| `test_invoices.py`, `test_payments.py`, `test_bills.py`, `test_company_settings.py`, `test_money.py`, `test_cash_flow.py` | Pass with no change to what they assert | Each area's own |

### Unit tests: frontend (Vitest)

| File | What it proves | Requirements |
|---|---|---|
| `accounting/AccountingPages.test.tsx` (new) | Each of the four with its title, its Coming soon chip and its words from J26, at its own address. `/accounting` opens Profit and loss. No request to the backend is made | J25, J26 |
| `components/UserMenu.test.tsx` | The Accounting label and its four links in order between the theme and Company settings, each opening its page and closing the menu, reached with the arrow keys, Enter and Space. The menu without a name still has them | N7, J25 |
| `components/Shell.test.tsx` | The top bar has nine links, and none is current on an accounting address | N1, J25 |
| `App.test.tsx` | The four routes, with the menu's links handed through `App.tsx` | J25 |
| `colors.test.ts`, `layout.test.ts` | Unchanged. They keep the pages free of color values, and `components/` free of `accounting/` | Color tokens, Layout rules |

### End-to-end tests (Playwright Test)

| File | What it proves | Requirements |
|---|---|---|
| `e2e/accounting.spec.ts` (new) | On a fresh copy: the menu holds Accounting between the theme and Company settings with its four links, and each opens its page with its title, chip and words, with no top bar link marked and nothing in the console. A reload keeps the page. Titles are in Instrument Sans, and the panel takes its token, in light and dark mode. Through the API on the same copy, an invoice issued, a payment recorded and deleted, a bill added, changed, marked paid and unpaid and deleted, and an opening balance saved and cleared, each followed by reading the balances: Receivable, Payable and the books' totals as the invoices and bills say, and Cash today the same to the cent as the dashboard's cash flow | J19, J20, J25 to J27 |
| `e2e/menu.spec.ts` | The menu's items with the four links, and the keyboard order through them | N7, L1 |
| `e2e/data.spec.ts` | After seed, the books balance and Receivable matches. After empty, only the opening balance's entry remains | J17, J18, C4 |
| `e2e/security.spec.ts` | The books' routes refuse a request with no token | Security |
| `e2e/stress.spec.ts` | The books' three reads in under 200ms at the Q1 limits, the median of five | Q1, J24 |

By hand, at ui-check: the four pages and the open menu in light and dark mode, against the brand skill and `docs/spec.md`.
