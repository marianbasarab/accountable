# Paid invoices

## Problem

To see which invoices have been paid, a teammate opens Invoices and picks the Paid filter every time. Nowhere lists only the invoices that are fully paid, with when each was paid and how long the customer took.

## Proposed outcome

A **Paid invoices** section, with its own link in the top bar straight after Invoices, at `/invoices/paid`.

- It lists only paid invoices: issued, not void, with payments that add up to the total (V3). No drafts, part-paid, overdue or void invoices.
- Its columns are Number, Organization, Deal, Issued, Paid on, Days to pay and Total. Paid on is the date of the payment that cleared the invoice. Days to pay counts from the issue date to that day.
- It's sorted newest Paid on first. Every column sorts, as in the other tables (T3).
- It has a search box like the other tables, matching the number, the organization and the deal.
- Above the table, one line gives the total of the invoices listed and how many there are, such as "$48,250.00 paid across 12 invoices". It follows the search.
- Choosing a row opens that invoice's own page.
- With none, it says "No paid invoices yet."

## Constraints

- It reads only: no new tables and no migration. The page and the Invoices table's Paid filter decide "paid" by the same rule, so they always list the same invoices.
- The top bar now has ten sections. All ten must fit on one line at 1280px wide and every width above, in light and dark mode (N1, Q2), with no wrapping and nothing cut off. Every test that counts the top bar's links or lists its sections changes with it.
- It follows the brand skill and the other tables' layout, works by keyboard with a visible focus ring, and leaves nothing in the console.
- At the Q1 limits, 1,000 invoices and 1,500 payments, the page opens in under a second.

## Not in this change

- Recording, deleting or editing payments from this page
- Exporting the list, or filtering it by dates
- Changes to the Invoices page itself

## Success criteria

1. Paid invoices is in the top bar straight after Invoices. All ten links are on one line at 1280 by 720, in light and dark mode.
2. On the sample data, the page lists exactly the invoices the Invoices table's Paid filter counts, with the same count.
3. Recording the payment that clears an invoice puts it on the page. Deleting that payment takes it off.
4. Choosing a row opens the invoice's page, and the total line matches the rows listed, also after a search.
5. Backend, frontend and end-to-end tests cover the above.

## Decisions

- Paid invoices is the ninth link and Bills the tenth. `/invoices/paid` is matched before `/invoices/<id>`, and Invoices stays unmarked there so one link is current. The icon is badge-check.
- The ten links didn't fit at the old padding, so below 1792px they have 6px either side, the bar's gaps are 20px and the search box is 140px, and icons return from 1792px rather than 1536px. The spec asks for at least 8px to spare at 1280 and 1792, and the build measures it.
- Paid on is the latest payment's date, and Days to pay is that date less the issue date. Ties on Paid on sort by invoice number, newest first.
- The page reads one new route, `GET /invoices/paid`, built on the same rule in `invoices/figures.py` as the list's status. Sorting, search and the total line are done in the browser, with the total added in whole cents. The Copilot gets no new tool.
- The total line says "1 invoice" for one, and "$0.00 paid across 0 invoices" when a search matches nothing. "No paid invoices yet." shows, with no total line, only when no invoice is paid at all.
