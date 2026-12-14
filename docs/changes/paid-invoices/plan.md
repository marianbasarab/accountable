# Plan: Paid invoices

This plan turns the intent, and the spec already updated on this branch (V32 to V39, N1, the shell's screen, search.md, backend.md, frontend.md, architecture.md and testing.md), into build work: which files change, in what order, what could go wrong and how we'll know it works. Ids such as V33 and N1 are the spec's requirements. The intent wins over the spec, and the spec wins over this plan. If the build shows the spec is wrong, fix the spec in the same change and say so in `docs/STATUS.md`.

The plan ends with the build. ui-check, the review and `docs/IMPROVE.md` come after it. The work is written as a list of changes and tests, and no code is part of it. Commits are the project owner's.

## Files that change

The change reads only: no table and no migration. It adds one backend route, one page, a caption slot in the shared table, a tenth top bar link, and a tighter top bar.

### Docs

| File | Change |
|---|---|
| `docs/STATUS.md` | A section for this change when it's done: what was built, the measured top bar room at 1280 and 1792 (shell.md asks for at least 8px to spare), and the tests that count links |
| `docs/specs/testing.md` | Written from the plan already. Before the build ends, read each line it added for this change against the tests, and fix the line or the test where they differ. Add the measured room beside the layout test's row |
| `docs/specs/shell.md`, `invoices.md`, `backend.md`, `frontend.md`, `architecture.md`, `search.md`, `bills.md`, `docs/spec.md` | Already describe the change. If measuring the bar changes a figure (6px, 20px, 140px, 1792px), change it in `shell.md` and `search.md` the same day |

### Backend: new files

| File | Contents |
|---|---|
| `backend/accountable/invoices/routers/paid.py` | `GET /invoices/paid` (V32 to V34, V39): one grouped query over issued invoices with their payments' sum, latest `paid_on` and the organization and deal names, keeping those whose payments add up to the total, then each row's `days_to_pay`. Totals as strings of digits, as the other money routes send them. No `today`: whether an invoice is paid doesn't depend on the day |
| `backend/tests/test_paid_invoices.py` | See Proof |

### Backend: existing files

| File | Change |
|---|---|
| `backend/accountable/invoices/figures.py` | The one rule for Paid with Paid on and Days to pay (V33, V34): a function taking the status, total and paid cents, which `shows_as` uses for its Paid case and the new route uses to keep a row, so the two can't differ. `shows_as`'s answers don't change |
| `backend/accountable/invoices/schemas.py` | The reply's row model and its list, the digits type the other routes use for money |
| `backend/accountable/invoices/routers/__init__.py` | Export the new router, if it lists the others |
| `backend/accountable/main.py` | Add `paid.router` before `invoices.router`, beside `money.router`, so `/invoices/paid` is never read as an invoice's id. Extend the comment there |
| `backend/tests/test_every_route.py` | `("GET", "/api/invoices/paid") in READS`, so the route is walked as every read is |
| `backend/tests/test_limits.py` | `/api/invoices/paid` in the list of reads that must be quick at the Q1 limits (200ms), and its query count in the table of counts, a fixed 2 as `/api/invoices` has |

The Copilot's tools aren't touched (intent, Decisions). `copilot/tools.py` reads the invoices list with its status filter, which already answers "which invoices are paid".

### Frontend: new files

| File | Contents |
|---|---|
| `frontend/src/invoices/pages/PaidInvoices.tsx` | The page at `/invoices/paid` (V32 to V38): title "Paid invoices" with no Add button, the `DataTable` with the seven columns, default sort Paid on newest first, the total line as the table's caption, and "No paid invoices yet." with no button. Number sorts by `issue_order` as the Invoices table's does, so the two share that column's sort function and tie-break (V35). Sums the rows' digit strings as whole numbers with `lib/money.ts`, never as JavaScript numbers (V36), and writes "invoice" or "invoices" by the count |
| `frontend/src/invoices/pages/PaidInvoices.test.tsx` | See Proof |

### Frontend: existing files

| File | Change |
|---|---|
| `frontend/src/invoices/queries.ts` | The reply's row type and `usePaidInvoices`, keyed under `["invoices", "paid"]` so every write that already refreshes the invoices refreshes it (V33). Check that `useInvoiceWrite` and the delete and payment writes invalidate by the `"invoices"` prefix. If one invalidates only the list or one invoice, widen it. Not keyed by today: whether an invoice is paid doesn't change with the day |
| `frontend/src/components/DataTable.tsx` | A `caption` prop, `(matching: T[]) => ReactNode`, drawn between the search row and the panel, given the rows left by the search and filters, not the page shown (V36, T5). The existing `summary` sits above the search box and isn't given the rows, so it can't give a line that follows the search. Nothing else in the table changes and the other tables don't set it |
| `frontend/src/components/DataTable.test.tsx` | A test for `caption` (see Proof) |
| `frontend/src/App.tsx` | The section after Invoices: `/invoices/paid`, "Paid invoices", lucide's `BadgeCheck` drawn like the other lucide icons. The route `{ path: "/invoices/paid", element: <PaidInvoices /> }`, before `/invoices/:id` if the router needs the order. Update the comment above `SECTIONS` |
| `frontend/src/components/Shell.tsx` | Below 1792px: links with 6px either side, 20px between the bar's parts, icons hidden. From 1792px: icons, 12px, 28px. Invoices' link ends at its own address (`end`) when another section starts with it, so it isn't marked on `/invoices/paid`: the sections get an optional `end`, which `App.tsx` sets for Invoices, and `/invoices/12` still marks Invoices because the invoice's page isn't a section with its own link. Update the comments that say nine and 1536 |
| `frontend/src/search/` (the search box component that sets the 180px) | 140px below 1792px and 180px from there (search.md). Find it with a search for `w-[180px]` before editing |

### Tests: existing files that change with the ten links

Searched for the count of links, the list of sections, the Tab walk, the icon breakpoint and the one-line check. Each is a file the change makes wrong:

| File | Change |
|---|---|
| `frontend/src/App.test.tsx` | The list of links in order gets `["Paid invoices", "/invoices/paid"]` after Invoices, and the title says ten. The test at about line 349 that lists addresses and headings gets `/invoices/paid`. Add the marking tests listed under Proof |
| `frontend/src/components/Shell.test.tsx` | Its `LABELS` and counts follow the sections it is given. Check that the test of icons, if it has one, uses 1792 |
| `e2e/start.spec.ts` | "the nine sections" becomes ten: the count, the list of names with Paid invoices after Invoices, and the heading check for each (the page's title is the heading) |
| `e2e/settings.spec.ts` | `toHaveCount(9)` becomes 10 |
| `e2e/menu.spec.ts` | The count of 9 and the Tab loop's 9 become 10 |
| `e2e/accounting.spec.ts` | The count of 9 becomes 10, and the comment "Not a tenth section" becomes "an eleventh" |
| `e2e/quality.spec.ts` | Four places: the icons test, which becomes "from 1792px wide" with the widths 1792 and below (1791, 1536, 1440, 1280); the Tab walk, whose first count of presses and comment include one more link; the one-line test, whose array has ten 1s, and which is repeated at 1536 and 1792 and in dark mode (spec N1); and the sideways-overflow walk, which gets `/invoices/paid` in its list of addresses |
| `e2e/failures.spec.ts` | A row in the table of screens whose first and later reads fail: Paid invoices, address `/invoices/paid`, read `/api/invoices/paid` |
| `e2e/stress.spec.ts` | `["Paid invoices", "/invoices/paid"]` in the list of tables that open in under a second |
| `e2e/data.spec.ts` | If it walks every section after Seed and Empty, Paid invoices is in the walk, with its empty words after Empty |

### Tests: new files

| File | Contents |
|---|---|
| `e2e/paid-invoices.spec.ts` | See Proof |

## Order of work

One person, one branch. The backend comes first because the page reads it.

### Phase 1: the backend

1. Write `test_paid_invoices.py` from the spec's words, with the cases listed under Proof, and watch each fail.
2. Add the Paid rule to `figures.py` and use it from `shows_as`. The existing `test_invoice_figures.py` must pass untouched.
3. Add `paid.py`, its schemas and its place in `main.py`, before the invoices router. Make the tests pass.
4. Add the route to `test_every_route.py` and `test_limits.py`, and run those two.

### Phase 2: the page

1. Add `usePaidInvoices` and check which writes refresh `"invoices"`.
2. Add `caption` to `DataTable` with its test, written first.
3. Write `PaidInvoices.test.tsx` from the spec, then the page, then the route and the section in `App.tsx`.

### Phase 3: the top bar

1. Measure first. Before changing the bar, open the running app on a temporary database (`ACCOUNTABLE_DB=<scratchpad>/accountable.db npm run dev`), widths 1280, 1536 and 1792, with the widest date, in both modes. Write down each link's width and the room left.
2. Add the section with the bar as it is, and see it fail to fit.
3. Make the bar's changes (6px, 20px, 140px, 1792px). Measure again. If any width has under 8px to spare with a 15px scrollbar, change the figures, in the spec too, until it has.
4. Make `/invoices/paid` mark only Paid invoices.
5. The changed layout is shared by every page, so before and after it, measure each section's page at 1280 by 720 as AGENTS.md asks (whether it scrolls as a page or fills the window and scrolls inside it). The change is horizontal only, so no vertical figure should move: the bar stays 56px tall. Then run the end-to-end tests of every page that fills the window, the Pipeline's drag tests first.
6. Update every existing test in the table above.

### Phase 4: end to end, and finish

1. Write `e2e/paid-invoices.spec.ts`.
2. Run `npm run check:quick` as you go, and `npm run e2e -- e2e/paid-invoices.spec.ts e2e/start.spec.ts e2e/quality.spec.ts` for the chosen end-to-end tests. Stop every server started, by its own process ID.
3. Read each line this change added to `docs/specs/testing.md` and `docs/STATUS.md` against the tests and the code, and fix the line or the test where they differ.
4. Update `docs/STATUS.md`, with the measured room.
5. Run `npm run check` as AGENTS.md says, with the longest timeout, and fix failures in the code, not the rules.

This is the end of the build. ui-check, the review and `docs/IMPROVE.md` follow.

## Risks

Most damaging first.

1. **The ten links don't fit.** A tenth label is wider than the 29px the bar had at 1280, so a wrapped or cut-off link is likely, at one of 1280, 1536 or 1792 and in dark mode as well. The figures in the spec are an estimate. Measure before and after (Phase 3), and let the measured room decide the figures. The one-line test checks 1280, 1536 and 1792, with the widest date, and a link's lines count of 1 each.
2. **The page and the Paid filter disagree.** Two places deciding "paid" would drift, as when one rounds or counts a void invoice. Both go through one function in `figures.py`, and a test compares the route's ids with the list's `shows_as == "paid"` on the sample data and on a dataset of every status, which is the only way a drift would show.
3. **`/invoices/paid` read as an invoice's id.** A route added after `/invoices/{invoice_id}` would answer 422 for "paid". The router goes first in `main.py`, and a test, as `test_money.py` has for money, asks for it. The frontend's route must also not send "paid" to the invoice page, which would say "This invoice no longer exists" (N4).
4. **A stale page after a payment.** If a payment's save doesn't refresh `["invoices", "paid"]`, the page keeps showing an invoice a deleted payment took off, or misses one. The key sits under `"invoices"`, and the end-to-end test records and deletes a payment on the invoice's page and goes back.
5. **The total line is wrong past 2^53 cents, or doesn't follow the search.** Summing totals as JavaScript numbers loses cents. The caption gets the rows the search leaves, not the visible page, and adds them as whole numbers. A unit test has two totals past 2^53 and a search.
6. **Two links marked current.** `NavLink` marks `/invoices` for `/invoices/paid` too, since the address starts with it. Invoices ends at its own address, and a test pins both cases, `/invoices/paid` and `/invoices/12`.
7. **The caption slot changes other tables.** `DataTable` is shared by every table. The slot is optional, nothing else in the table moves, and the existing `DataTable` tests, which must pass untouched, show it.
8. **Paid on from the wrong payment.** Payments can be recorded out of date order, so "the last recorded" and "the latest dated" differ. The spec says the latest date. A test records a later-dated payment first, then an earlier one.
9. **Tests that count links left behind.** AGENTS.md warns that only the full run finds one. The table above lists the five that count them and the others found by search (`quality.spec.ts` four times, `accounting.spec.ts`, `failures.spec.ts`, `stress.spec.ts`, `data.spec.ts`). Search again for `toHaveCount(9)`, `nine`, `1, 1, 1` and `1536` before the full run.
10. **The page is slow at the limits.** At 1,000 invoices and 1,500 payments the reply is one grouped query. The route does no query per invoice, and `test_limits.py` checks the count of queries and 200ms.
11. **Dark mode and brand.** The total line is plain body text in ink and muted ink, with no color of its own, so it holds in both modes. ui-check looks at it after the build.
12. **A removed Add button.** `DataTable` takes `onAdd` for its empty state, which `PaidInvoices` doesn't give. Check that the table draws the empty state without a button when `empty.add` is missing, and that a search with no match still offers to clear (T7).

## Proof

`npm run check` runs everything below and fails if anything fails. The existing tests must still pass, with only the changes listed under [Tests: existing files that change with the ten links](#tests-existing-files-that-change-with-the-ten-links).

The intent's success criteria:

1. Paid invoices is in the top bar straight after Invoices, with all ten links on one line at 1280 by 720, in light and dark mode: `App.test.tsx` for the order, `e2e/start.spec.ts` and `e2e/quality.spec.ts` for the line.
2. On the sample data, the page lists exactly the invoices the Invoices table's Paid filter counts, with the same count: `test_paid_invoices.py` through the API, and `e2e/paid-invoices.spec.ts` through the two pages.
3. Recording the payment that clears an invoice puts it on the page, and deleting that payment takes it off: `test_paid_invoices.py`, and `e2e/paid-invoices.spec.ts`.
4. Choosing a row opens the invoice's page, and the total line matches the rows listed, also after a search: `PaidInvoices.test.tsx`, and `e2e/paid-invoices.spec.ts`.
5. Backend, frontend and end-to-end tests cover the above: the tables below.

### Unit tests: backend (pytest)

| File | What it proves | Requirements |
|---|---|---|
| `test_paid_invoices.py` (new) | Only an issued, not void invoice whose payments add up to its total is listed, never a draft, a part paid, an overdue or a void one. Each row's Paid on is its latest payment's date, even when a later-dated payment was recorded first, and Days to pay is the days from its issue date, 0 on the day of issue and right across a month's end. Deleting the clearing payment takes it off, and recording it again puts it back. On the sample data the ids and the count equal those of `GET /invoices` with `shows_as == "paid"`, and so on a dataset with every status. An empty database gives an empty list. Totals past 2^53 cents arrive as exact digits. `/api/invoices/paid` is answered as itself and not as an invoice's id (422), as `test_money.py` does for money. The row carries what the page needs: id, number, `issue_order`, organization, deal, issue date, `paid_on`, `days_to_pay`, total | V32 to V34, V39 |
| `test_invoice_figures.py` (existing, unchanged) | `shows_as` still answers as before after the rule moves | V3 |
| `test_every_route.py` (existing) | The new route is found among the reads, and answers without a 500 in both copies | V32 |
| `test_limits.py` (existing) | At 1,000 invoices and 1,500 payments, `/api/invoices/paid` answers in under 200ms, from a fixed number of queries | V39, Q1 |

### Unit tests: frontend (Vitest)

| File | What it proves | Requirements |
|---|---|---|
| `invoices/pages/PaidInvoices.test.tsx` (new) | The title "Paid invoices" and no Add button. The seven column headings in order. Rows sorted by Paid on, newest first, with ties by number, latest issued first. Each heading sorts ascending, then descending, Number by issue order, Days to pay and Total as numbers, Paid on and Issued as dates. Search matching the number, the organization and the deal, ignoring case, and not the Bill to. The total line "$48,250.00 paid across 12 invoices" from rows given with cents, "1 invoice" for one, and following the search, down to "$0.00 paid across 0 invoices", with two totals past 2^53 cents added exactly. The line counts every row the search leaves, not the page shown, over 50 rows. Days to pay "28 days", "1 day", "0 days". "No paid invoices yet." with no total line and no button, a search that leaves none offering to clear it (T7), a failed first read with Try again and a failed later read keeping the rows (N6). Each row a link to `/invoices/<id>`, reached and opened by keyboard | V32, V34 to V38 |
| `components/DataTable.test.tsx` (existing) | `caption` is given the rows the search leaves, not the page, sits between the search box and the table, and nothing is drawn when it isn't set | V36 |
| `App.test.tsx` (existing) | The ten links in order with Paid invoices after Invoices and Bills last. At `/invoices/paid` only Paid invoices is current and at `/invoices/12` only Invoices. "paid" is never shown the invoice page's "no longer exists". The page makes one read, of `/invoices/paid` | N1, V32 |
| `components/Shell.test.tsx` (existing) | An accounting address still marks no section. The sections' `end` option marks one section at a time | N1, N7 |
| `invoices/queries` through the page tests | A recorded payment, a deleted payment, an issue and a void refresh the paid list (the mocked API's read counts go up) | V33 |

### End-to-end tests (Playwright)

| File | What it proves | Requirements |
|---|---|---|
| `e2e/paid-invoices.spec.ts` (new) | On the sample data, the page lists the invoices Invoices' Paid filter counts: the same count and the same numbers, read from both pages. A new invoice is issued, a part payment leaves it off, the payment that clears it puts it on with Paid on that payment's date and the right Days to pay, and deleting that payment takes it off. A row opens its invoice's page, and Back returns to the same search and sort. The total line, after a search and after a sort, equals the sum of the rows shown. Each column heading sorts. The empty state after Empty, and an invoice that is part paid, void or a draft never listed. The page by keyboard: Tab reaches the search box and each row's link with a visible focus ring, and Enter opens it. Nothing in the console. In dark mode the page has the same rows | V32 to V38, Q2, Q3 |
| `e2e/start.spec.ts` (existing) | Ten links, Paid invoices after Invoices, each opening its heading and marked current | N1, N2 |
| `e2e/quality.spec.ts` (existing) | At 1280 by 720, and at 1536 and 1792, in light and dark mode, with the widest date: the bar 56px tall, ten links of one line each, no part wider than the bar, the date on one line. Icons from 1792px and not below. The Tab walk reaches Paid invoices' link with a ring. The page has no sideways overflow. A walk through every screen, Paid invoices included, logs no console error | N1, Q2, Q3 |
| `e2e/menu.spec.ts`, `e2e/settings.spec.ts`, `e2e/accounting.spec.ts` (existing) | The count and the Tab order follow ten links | N1, N7 |
| `e2e/failures.spec.ts` (existing) | Paid invoices' failed first read says so with Try again, and a failed later read keeps the rows | N6 |
| `e2e/stress.spec.ts` (existing) | At the Q1 limits, Paid invoices opens in under a second | V39, Q1 |
| `e2e/pipeline.spec.ts` (existing, unchanged) | The pages that fill the window still measure where they did after the bar changed | Phase 3 |

By hand, at ui-check after the build: the page and its total line in both modes against the brand skill, the ten links at 1280 by 720 and at 1792, the focus ring, and the console.
