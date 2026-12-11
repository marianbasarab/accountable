## Review of books

Reviewed: the working tree against `main` (merge base: main's tip), 5 commits, 65 files. None were uncommitted or untracked. Plan: `docs/changes/books/plan.md` and `intent.md`. I couldn't run the app or any tests, so nothing below was confirmed by a run.

Not read: None. Every file in `--stat` was read, or its diff was. The 8 test files and `e2e/*.spec.ts` were checked against the plan's lists. Only `test_books_checks.py` was read line by line. The other test files were read for coverage, not for each assertion.

### Important

1. **`GET /books/monthly` returns a 500 for a year before 1000.** The `Month` pattern `[0-9]{4}-(0[1-9]|1[0-2])` lets `0000-01` and `0001-03` through.
   - `from=0000-01` fails in `_months_between`. `date.fromisoformat("0000-01-01")` raises `ValueError`, which is not a 422.
   - `from=0001-01&to=0001-03` passes `_months_between`. `months._month` then builds the key `"1-01"` without zero padding. `shown[0].first_day` calls `date.fromisoformat("1-01-01")`, which raises.
   - The default range with `to=0001-05` fails the same way, in `_default_range` and `last_months`.
   - Any signed-in caller gets the generic 500 instead of the 422 that a bad month should give. No test in `test_books_reports.py` or `test_every_route.py` tries a year under 1000.
   - Fix: reject years before 1900 in `_month` in `books/schemas.py`, or catch the error and raise `api.FieldError`. Add a test.
   - `backend/accountable/books/router.py:97` and `:149-153`, `backend/accountable/books/schemas.py:26`. (J22, J24) Pass: Bugs.

### Nits

1. **A range with `from` after `to` isn't refused on `/books/entries`.** It returns an empty page with no error. `/books/monthly` gives a 422 for the same mistake. J23 doesn't say which is right. `backend/accountable/books/router.py:178-201`.
2. **The sample data's bill paid date is clamped to the cash flow's first month.** `paid_on` now clamps to the first day of the first cash-flow month so criterion 4 holds. M3 in `running.md` describes this. It still changes the existing sample data's paid dates, which is worth a line in STATUS. `backend/accountable/bills/sample_data.py:213-222`.

### Checked

- **Bugs:**
  - Followed `posting.py` (balance check, zero-line drop, `post_many` ordering, `reverse` once only) and `bills/ledger.sync` for J12.
  - `sync` covers add, add already paid, mark paid and unpaid, a changed paid date, zero totals, and delete. Kinds match J12.
  - Followed the opening-balance sync through set, change, below zero, `0` and clear. Followed invoice issue, void, and payment record and delete. All post inside the writing transaction. Void and delete reverse before the delete.
  - Followed migration `0012` (draft excluded, void invoice reversal, paid bill entry, negative opening balance, zero lines dropped) and the `cli` wipe and `empty` repost.
  - Found only the finding above.
- **Security:**
  - The books routes are read-only GETs. They sit in `AREAS`, so they get the same token check as the other areas.
  - `created_by` comes from the token. The chart is in `KEPT`. Row-level security is on the three tables on Postgres. The account code is limited to four digits. The page limit is capped at 200.
  - Found nothing.
- **Matches spec and plan:**
  - The files, routes, tables, indexes, accounts and menu group match `plan.md` and J1 to J27.
  - The four checks are in their own file. They read the records and the books through the tables, and they run after each kind of change.
  - The claims of 405 on writes, no token and sums past 2^53 have test files listed in the plan. I read the plan's list and the checks file but not each of those assertions.
  - Gap: no test tries a pre-1000 year on `/monthly` (finding 1).
- **Described by the spec:**
  - `books.md` is new and in the index. `architecture`, `backend`, `bills`, `invoices`, `running`, `settings`, `shell`, `testing`, `cash-flow` and `spec.md` are updated. The clearing SQL in STATUS names `journal_lines` and `journal_entries` and leaves `accounts`.
  - All the code I read is described. Found nothing out of date.
- **Follows STANDARDS.md:** I read `docs/STANDARDS.md`. The change keeps `books/` importing only the top level, and the areas keep their posting in their own `ledger.py`. The frontend keeps `components/` free of `accounting/` paths, and the pages use tokens, not color values. I found nothing against the standards. `npm run check` and the 1-second limit on unit tests weren't run, so the plan's "Phase 6" results are unconfirmed.
