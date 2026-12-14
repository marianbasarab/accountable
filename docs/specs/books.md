# Spec: The books and the Accounting pages

Part of the [spec](../spec.md), which has the summary, the terms, the quality rules and the index of every area file.

## The books

- **J1.** Accountable keeps double-entry books in the background. Every event that moves money posts a journal entry, in the same save that causes it, and nobody types an entry in. The books are there so that reports can say whether the business is making a profit, what it owns and owes on a given day, and whether the figures add up as an accountant would expect. The reports themselves aren't built yet: the four Accounting pages say they're coming ([J26](#the-accounting-pages)). What the books give them is in [What the books give reports](#what-the-books-give-reports).
- **J2.** The chart of accounts is fixed. Nobody adds, renames or removes an account, and the Settings and the API have no way to.

| Code | Account | Type | Normal side |
|---|---|---|---|
| 1000 | Cash | Asset | Debit |
| 1100 | Receivable | Asset | Debit |
| 2000 | Payable | Liability | Credit |
| 2100 | Tax payable | Liability | Credit |
| 3000 | Owner's equity | Equity | Credit |
| 4000 | Revenue | Revenue | Credit |
| 5100 | Software | Expense | Debit |
| 5200 | Contractors | Expense | Debit |
| 5300 | Travel | Expense | Debit |
| 5400 | Office | Expense | Debit |
| 5500 | Marketing | Expense | Debit |
| 5900 | Other | Expense | Debit |

The six expense accounts are the six bill categories ([E6](bills.md#bills)), in the same order, and each takes the bills of the category it's named for.

- **J3.** A journal entry has a date, a kind, the record it came from, who made the change, and two or more lines. A line is a debit or a credit of one account, in whole US cents, more than $0.00. Every entry balances: its debits equal its credits, to the cent. The backend refuses to post one that doesn't, and a test checks each posting ([J19](#the-four-checks)). A line of $0.00 is never posted, so an invoice with no tax has no Tax payable line, and an event whose lines are all $0.00, such as a bill of $0.00, posts no entry at all.
- **J4.** Entries are never changed or deleted: nothing in the app, the API or a migration edits or removes one, apart from the commands that clear all the data (J18). When something is voided, deleted, changed or undone, a **reversal** cancels the old entry. It has the same lines with debits and credits swapped, it's dated the same as the entry it reverses, not the day the change was made, and it says which entry it reverses. A changed bill or opening balance then posts a new entry. Because a reversal carries the old entry's date, every month's figures still match the records for that month, and a figure for a month that's over never moves because of a change made later. An entry is reversed at most once.
- **J5.** An entry is posted in the same database transaction as the change that causes it, under the write lock like every write, so a record never exists without its entry, and an entry never exists without its record. If the entry can't be posted, the change isn't made, and the person sees the same error as for any failed save.
- **J6.** Each entry records which record it came from, what kind of event it was, and who made the change, taken from the token as for every save (U7). The record is one of an invoice, a payment, a bill or the opening balance. The kind is one of `invoice_issued`, `invoice_voided`, `payment_recorded`, `payment_deleted`, `bill_added`, `bill_changed`, `bill_deleted`, `bill_paid`, `bill_unpaid`, `opening_balance_set`, `opening_balance_changed` and `opening_balance_cleared`. A reversal's kind says what caused it, so the reversal made by deleting a payment is `payment_deleted`. Entries carry the day they were posted, in UTC, as every record does.

## What posts

Every amount is in whole cents. Dates are the record's own dates, never the day of the change.

| Event | Entry | Date |
|---|---|---|
| An invoice is issued (V10) | Debit Receivable with the invoice's total. Credit Revenue with its subtotal. Credit Tax payable with its tax | The issue date |
| An invoice is voided (V14) | A reversal of the entry for issuing it | The issue date |
| A payment is recorded (V15) | Debit Cash. Credit Receivable. Both with the payment's amount | The payment's date |
| A payment is deleted (V17) | A reversal of the payment's entry | The payment's date |
| A bill is added (E16) | Debit the expense account for its category with its total, tax included. Credit Payable with the same | The bill date |
| A bill is marked paid (E9, E11) | Debit Payable. Credit Cash. Both with the bill's total | The date it was paid |
| A bill is marked unpaid (E10, E11) | A reversal of the entry for marking it paid | The date it was paid |
| A bill is changed (E16) | See J12 | |
| A bill is deleted (E17) | A reversal of each entry it has that hasn't been reversed: the bill's, and its paid one if it's paid | Each reversed entry's own date |
| The opening balance is saved (B23) | Debit Cash. Credit Owner's equity. Both with the balance, or the other way round for a balance below zero | The opening balance's date |

- **J7.** Issuing an invoice posts its entry in the transaction that issues it (V10). The amounts are the ones stored on the invoice, so the entry can never disagree with what the invoice and its PDF say. A draft has no entry, because nothing has been billed. A draft that is saved, changed or deleted posts nothing.
- **J8.** Voiding an invoice reverses the entry for its issue. An invoice with payments can't be voided (V14), so by then every payment has been deleted and reversed too, which leaves Receivable at zero for it. Tax payable isn't reduced by anything else: paying tax over isn't in the app yet.
- **J9.** A payment's entry is posted in the transaction that records it (V16). Deleting a payment reverses it. A payment can't be edited (V17), so nothing else changes one.
- **J10.** Revenue is counted when an invoice is issued, not when it's paid, and an expense when a bill is added, not when it's paid, so the books show what the business has earned and spent in each month, and Receivable and Payable show what's still to come in and go out.
- **J11.** A bill's total is its amount plus its tax. The tax is part of the expense, because Accountable doesn't claim tax back, so no account holds the tax on bills. A bill's supplier, due date, bill number and notes aren't on its entries, so changing only those posts nothing.
- **J12.** A bill has at most two live entries: the one for the bill, which carries its total, its category and its bill date, and, while it's paid, the one for its payment, which carries its total and its paid date. A save that changes what an entry carries reverses that entry, dated as it was, and posts a new one from the bill as it now is. So changing a bill's category from Travel to Office reverses the entry that debited Travel, and posts one that debits Office, both on the bill date. Changing a paid bill's total reverses both entries and posts both again. Marking a bill paid posts the paid entry, and marking it unpaid reverses it, whether it's done by the button, in the form or by Undo, and a change to the paid date reverses the paid entry and posts it again on the new date. A save that changes none of those posts nothing, and a bill added already paid has both entries. Each entry takes the kind of what caused it: `bill_added`, `bill_paid`, `bill_unpaid` or `bill_changed`, so both entries of a bill added already paid are `bill_added`, and a changed paid date, which reverses and posts the paid entry again, makes both `bill_changed`.
- **J13.** The opening balance's entry is posted in the transaction that saves the settings. Changing its amount or date reverses the old entry, dated as it was, and posts a new one. Clearing it reverses the old entry. A save of the settings that changes neither posts nothing, and an opening balance of $0.00 has no entry, though it's still saved. A balance below zero debits Owner's equity and credits Cash, so every entry still balances and Cash is below zero as the account was.
- **J14.** A save that fails a check, or an event that's refused, posts nothing and leaves the books as they were.

## Records that exist already

- **J15.** The books are complete from the first day. A database from before the books gets its entries from the migration that adds them: one for each issued and void invoice, with a reversal for each void one, one for each payment, each bill and each paid bill, and one for the opening balance if there is one. Each is dated as its event was. It credits the person who made the change: the invoice's `issued_by`, or for a reversal `voided_by`, the payment's `created_by`, a bill's `created_by` and, for its paid entry, its `updated_by`, and the settings' `updated_by`, or nobody where a record has none (U12). A deleted record, such as a payment deleted long ago, left nothing for the migration to post, and doesn't need an entry, because its entry and its reversal would have cancelled.
- **J16.** After the migration, posting from the app and posting from the migration agree: a test builds a database from records alone, runs the migration's backfill, and checks it gives the same lines as posting each event as it happens.
- **J17.** The sample data posts its entries the way the app does ([M3](running.md#sample-data)), so a new database has complete books, every sample invoice, payment, bill, paid bill and the sample void invoice with its reversal included, and the opening balance's entry. `npm run seed` resets the books with everything else.
- **J18.** The two commands that clear data are the only things that delete entries ([C4](running.md#running-and-keeping-data), [C11](running.md#running-and-keeping-data)). `npm run seed` and `npm run empty` delete every entry, and the chart of accounts stays, as the people do. `npm run empty` leaves the company settings, and so the opening balance, as they were (C4), so it then posts the opening balance's entry afresh, and the books still agree with the cash flow. The clearing steps for the shared app reset the settings and so leave no opening balance, and clear every entry.

## The four checks

- **J19.** Four checks prove the books agree with the records. They run in their own test file, `backend/tests/test_books_checks.py`, which no later change may edit, so a later change can't loosen them. Each runs on the sample data and again after every kind of change in the table above, including a void, a deleted payment, a bill changed, marked unpaid and deleted, and a changed and a cleared opening balance:
  1. **Every entry balances:** each entry's debits equal its credits, to the cent.
  2. **The books as a whole balance:** the debits of every line in the books equal the credits.
  3. **Receivable equals what the invoices say is owed:** Receivable's balance equals the total owed on every issued invoice, void ones left out, which is what the Money section shows customers owe (V29).
  4. **Payable equals the unpaid bills:** Payable's balance equals the total, tax included, of every unpaid bill, which is what the Money section calls what we owe (E21).
- **J20.** On a fresh copy with the sample data, the ledger's Cash on today's date equals the cash balance the dashboard's cash flow shows for today ([Y9](cash-flow.md#the-cash-balance)), to the cent. Both count the opening balance and every payment and paid bill dated from its day up to and including today. If a payment or a paid bill is dated before the opening balance's day, the cash flow leaves it out, because the opening balance already counts it (Y9), and the ledger counts it, because an entry is never left out. The two then differ by that amount. The sample data has none, so a test of J20 holds on it.

## What the books give reports

The reports will read the books through the backend's own routes ([API](backend.md#api)). Nothing here changes the books, and the routes need a token like every route. The backend's today is used wherever a date is left out.

- **J21.** An account's balance on a date counts every entry dated up to and including that date, whenever it was posted. The reply gives the account's debits, its credits and its balance, which is its debits less its credits for an account whose normal side is debit, and its credits less its debits for one whose normal side is credit. So a balance below zero means the account is on its other side. The route gives every account on the date, or one account, by its code.
- **J22.** Each account's totals month by month are its debits, its credits and its movement for each calendar month in a range, using the same sides. A month with no entries shows zeros, so a report has every month to draw. The range is at most 120 months and, left out, is the last 12 months including this one, as charts by month show (H4).
- **J23.** The entries behind any figure can be read, newest first by date, then by when they were posted, in pages: filtered by account, by a range of dates, or by the record they came from. So the entries behind a month's figure for an account are that account's entries from the month's first day to its last. Each entry shows its date, its kind, its lines with each account's code and name, which entry it reverses if it's a reversal, who made the change and when, and a link to the page of the record it came from: an invoice's page, a bill's page, or for a payment its invoice's page, and none for the opening balance. A deleted record's link leads to the page that says it no longer exists (N4), because an entry outlives its record.
- **J24.** Every sum is sent as a string of digits, with a minus sign in front of one below zero, as the cash flow's are (Prices in [the data model](backend.md#data-model)), because a sum of entries can pass what a browser holds exactly. At the limits in Q1, a balance, a month-by-month reply and a page of entries arrive in under 200ms, each from a few reads of the database, however many entries there are. A page of entries is never more than 200.

## The Accounting pages

- **J25.** Accounting is a group in the menu under the person's initials ([N7](shell.md#app-shell)), between the theme and Company settings, with four links: Profit and loss, Balance sheet, Journal and Aged balances. It isn't a tenth section in the top bar, which has room for nine at 1280px wide (N1). Each page has an address of its own, `/accounting/profit-and-loss`, `/accounting/balance-sheet`, `/accounting/journal` and `/accounting/aged-balances`, so refresh, back and forward work (N2). `/accounting` opens Profit and loss. On any of these pages no link in the top bar is marked as the current section.
- **J26.** For now each page says the report is coming soon and says plainly what it will show. Each has its title, "Coming soon" as a chip, and a few plain sentences. They read no data, so they have no failed read and nothing to wait for.

| Page | What it says |
|---|---|
| Profit and loss | "This report will show what the business earned and what it spent, month by month, and the profit or loss that leaves." |
| Balance sheet | "This report will show what the business owns and what it owes on any day you choose, and what's left for the owner." |
| Journal | "This page will list every entry in the books, with the invoice, payment or bill it came from." |
| Aged balances | "This report will show what customers owe us and what we owe suppliers, grouped by how late each is." |

- **J27.** The pages follow the app's design ([Visual design](visual-design.md#visual-design)), in light and dark mode, with text meeting the same contrast rules (L5). The books are the same for everyone on the team, so there's no setting for them.

## Screens

### Accounting pages

Each page is the page title in the heading style, "Profit and loss", with a "Coming soon" chip after it, on the page background under the top bar, as the other pages' titles are. Under it is one panel, on the panel color, rounded with no outline, as the other panels are, holding the page's sentences in body text and ink, at most about 60 characters wide so they read easily, with the page's name in the heading style as the panel's heading. The chip is the Draft chip's shape in muted ink on the page's own tint, and doesn't use a stage color, since it isn't a stage. No figures, charts or empty tables are drawn, because there's nothing to show yet, and nothing is faked.

### The menu's Accounting group

Under the theme's three choices in the menu ([Shell](shell.md#screens)), a space, then "Accounting" as a label in muted ink, as "Theme" is, over its four links, each a menu item with no icon, in the order of J25. Choosing one closes the menu and opens the page. The menu's width stays 240px and it grows taller. The links work with the arrow keys, Enter and Space as the other items do.
