Important findings: 0

## Review of paid-invoices

Reviewed: the working tree against `main` (merge base of `main` and `2eb8890`), 4 commits, 42 files changed, and nothing untracked. `docs/changes/paid-invoices/factory-metrics.json` has uncommitted edits. It is factory bookkeeping, not part of the change. Plan: `docs/changes/paid-invoices/plan.md`, with `intent.md`.

Not read: nothing was left unread, but some files were read only in part. I read the backend, the page, `DataTable`, `Shell` and `App` code in full. I read the diffs of `e2e/start`, `menu`, `quality`, `failures`, `stress` and `data` in full, and the `STATUS.md`, `testing.md` and `shell.md` diffs. I read only the test names and key assertions of `test_paid_invoices.py` (in full), `PaidInvoices.test.tsx` and `e2e/paid-invoices.spec.ts`, and the changed lines of `App.test.tsx` and `Shell.test.tsx`. I did not read the diffs of `e2e/accounting.spec.ts`, `e2e/problem.spec.ts`, `e2e/settings.spec.ts`, `DataTable.test.tsx`, `invoices.md`, `search.md`, `backend.md`, `frontend.md`, `architecture.md`, `bills.md` and `spec.md`. I could not run any tests.

### Important

None.

### Nits

1. **A step skipped, and the spec says why it matters.** `docs/STATUS.md` admits Phase 3 step 2 was not done. The build never watched ten links fail at the old padding, so nothing shows the one-line test can fail for that cause. The plan asked for this step.
2. **Plan not followed on `end`, and the plan's table is now stale.** The plan's Files table says Invoices' link gets an `end` option set in `App.tsx`. The build marks the section with the longest address instead (`frontend/src/components/Shell.tsx`). This is better, since `end` would unmark Invoices on `/invoices/12`. It is noted in STATUS and `frontend.md`, but `plan.md` and its Proof row for `Shell.test.tsx` ("The sections' `end` option") still describe the old design.
3. **A wide mock in the page's tests.** `PaidInvoices.test.tsx` has a test (line 254) that every write refreshes the paid list "since its key sits under invoices". It relies on `invalidateQueries()` with no arguments, as STATUS says. It would not catch a future write that invalidates only a narrower key. This is unconfirmed, because I did not read the test body.
4. **Organization shown is the invoice's own.** `backend/accountable/invoices/routers/paid.py` uses `invoices.organization_id` only. The list's `_organization` falls back to the deal's organization for drafts. Paid invoices are always issued, so the two agree. If an issued invoice ever has none, both show nothing.

### Checked

- **Bugs:**
  - `figures.is_paid` is now the single rule: `shows_as` calls it, and the route filters through it.
  - Paid on is `max(paid_on)`.
  - Days to pay cannot go negative, because `payments.py:40` refuses a payment dated before the issue date.
  - The grouped query uses an inner join to payments, so unpaid invoices drop out, and an outer join to organizations.
  - `paid.router` is registered before `invoices.router`, so "paid" is never read as an id. The frontend route is before `/invoices/:id`.
  - The total line adds BigInt totals. `DataTable` hands `caption` the filtered rows, not the page. With no match it shows "$0.00 paid across 0 invoices".
  - An optional `onAdd` removes the empty-state button.
  - Found no bug.
- **Limits both sides keep:** no new input or limit. Totals travel as digit strings (`CentsSum`). The sort uses `Number` for a single invoice's total, which fits. The sum uses BigInt. Found nothing.
- **Security:** the route is read-only and passes through the shared route walk (`test_every_route.py`). No secrets or personal data. Found nothing.
- **Matches the spec and plan.md:** V32 to V39 and N1 are each covered by a backend, frontend or end-to-end test.
  - Backend: `test_paid_invoices.py` has 14 cases, including the sample data against the Paid filter, out-of-order payments, past 2^53 cents and the route order.
  - Query count and speed: `test_limits.py` pins the route at 2 queries and 200ms.
  - Frontend and top bar: `PaidInvoices.test.tsx` and the one-line test in `quality.spec.ts`, which runs at 1280, 1536 and 1792 in both modes and checks at least 8px to spare.
  - Marking: `App.test.tsx` has the `/invoices/paid` and `/invoices/12` marking test.
  - Link counts: the tests that count links were all updated. `quality` and `menu` have the Tab walk, and `start` has the heading checks.
  - Deviations: the `end` change above, and the skipped step.
- **Described by the spec:** `invoices.md`, `shell.md`, `testing.md` and `STATUS.md` describe the page, the route, the bar's figures, the measured room and the tests. I did not read the diffs of the other spec files. They are in the stat and are mentioned in STATUS and `testing.md`.
- **Follows STANDARDS.md:** I skipped style, as asked. The code is small and the docs are in the same change.

---

Second pass, on the part the first pass left unread (re-run because the first report said it left part of the change unread).

## Review of paid-invoices (my part only)

Reviewed: the working tree against `main`, merge base `74e9bae` or earlier on `main`. The branch has 4 commits and 42 files, plus the uncommitted `docs/changes/paid-invoices/factory-metrics.json`. I read these diffs and files:
- `e2e/accounting.spec.ts`, `e2e/problem.spec.ts`, `e2e/settings.spec.ts`
- `frontend/src/components/DataTable.test.tsx`
- `frontend/src/invoices/pages/PaidInvoices.test.tsx` and `PaidInvoices.tsx`, in full
- `e2e/paid-invoices.spec.ts`, in full
- `backend/tests/test_paid_invoices.py`
- the docs: `spec.md`, `invoices.md`, `search.md`, `backend.md`, `frontend.md`, `architecture.md`, `bills.md`, plus `shell.md`, `testing.md` and `STATUS.md`

For the code the tests and docs describe, I also read `paid.py`, `figures.py`, `schemas.py`, `main.py`, `Shell.tsx`, `App.tsx`, `DataTable.tsx`, `queries.ts`, `records.ts` and the diffs of the other tests that count links. Plan: `docs/changes/paid-invoices/plan.md`.

Not read: None. I couldn't run any tests, so nothing was confirmed by running it. I grepped the specs, the e2e specs and the frontend for leftover "nine", "ninth", `toHaveCount(9)` and "1536". The only hits are in records of past changes and old STATUS entries.

### Important

None.

### Nits

1. **The "not the Bill to" search test can't fail.** `PaidInvoices.test.tsx` types "Attn" and expects "No invoices match." The `PaidInvoice` type and the rows have no Bill to field, so the test would pass even if the page searched it. The "Bill to isn't searched" part of V35 and the plan's Proof isn't tested.
2. **The write-refresh test proves less than its title says.** In `PaidInvoices.test.tsx` the test "is refreshed by every write…" calls `client.invalidateQueries()` with no key, so it would pass whatever key the page used. In the code, `useWrite` does invalidate everything, and `useDeleteRecord` skips only `["invoices", id]`, so the claim is true. The e2e test "a payment recorded on an invoice's page…" covers the real path. The unit test needs a more honest title, or it should run a real write.
3. **A "draft never listed" assertion that checks nothing.** `e2e/paid-invoices.spec.ts:141` expects no link named "Draft". Draft invoices have no number, and no row has a link with that name, so it would pass if the draft were listed. Check the draft's deal name or the row count instead.
4. **Tab-walk press count in the keyboard test.** `e2e/paid-invoices.spec.ts:221-224` counts one Tab for the search box plus one per column heading. It assumes the empty search box has no Clear button in the tab order. This is unconfirmed. Run `npm run e2e -- e2e/paid-invoices.spec.ts -g keyboard`.
5. **A comment overstates a check.** `e2e/quality.spec.ts:384-385` says the room is measured "with the scrollbar's room taken off", but no scrollbar width is subtracted. The 8px floor is met, since the measured spare is 38px or more. Also, the figures in the `testing.md` layout row (38, 294 and 134px) are only logged by the test, not asserted. `STATUS.md` admits the "watch it fail first" step of Phase 3 was skipped.

### Checked

- **Bugs:** I read the tests and the page against the backend route and `figures.py`. `is_paid` and `shows_as` agree. The route's inner join drops an issued invoice with no payments, but an issued invoice always has a total over $0 (`NOTHING_TO_PAY`), so no invoice shows as paid without a payment and the two lists can't differ. The sort expectations in `PaidInvoices.test.tsx` match the data and the tie rule: stable order after sorting by `issue_order` descending. The sums are right, including 2×9007199254740993 cents = $180,143,985,094,819.86. Nothing wrong found.
- **Limits both sides keep:** BigInt totals on the page. `Number(total)` is used only to sort a single invoice's total. No limit is sent from the frontend. Nothing found.
- **Security:** the route is a read of existing data, and the e2e helpers touch only test databases. Nothing found.
- **Matches the spec and plan:**
  - V32 to V39 each have a test.
  - Paid on being the latest payment's date is covered by `test_paid_on_is_the_latest_payments_date_even_when_it_was_recorded_first`.
  - Only Paid invoices being marked on `/invoices/paid` is covered in `App.test.tsx` and `Shell.test.tsx`.
  - The one deviation from the plan, longest-address marking instead of `end`, is recorded in `STATUS.md` and `frontend.md`.
  - The test counts in `STATUS.md` (14 backend, 11 e2e) match the files.
  - The changes to `accounting`, `settings`, `problem` and `DataTable` tests are correct. `exact: true` is added where "Paid invoices" would also match "Invoices". The new `DataTable` tests cover `caption` and a table with no `onAdd`.
- **Described by the spec:**
  - `invoices.md` (V1 and V32 to V39, plus the screen), `search.md`, `backend.md`, `frontend.md`, `architecture.md`, `bills.md`, `shell.md`, `spec.md` and `testing.md` all match the code. This includes 6px, 20px, 140px, 1792px, the ten sections and the Paid invoices terms.
  - The index range V1 to V39 is updated.
  - No stale "nine" in the specs.
- **Follows STANDARDS.md:** I checked the tests I read for expectations taken from the spec's words (labels, order, "1 day" and "0 days", the empty text). I found no test written to match what the code happened to do.
