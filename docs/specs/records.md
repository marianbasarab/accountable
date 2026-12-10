# Records: tables and deletion

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md). Requirement and decision numbers are shared across the whole spec.

## Decisions

- **8. Tables show 25 rows a page** (T8). Search, filter and sort work on every row, and the page then shows its 25.

## Requirements

### Tables (Organizations, Contacts, Deals)

- **T1** A search box filters rows as you type, matching any text column, case ignored.
- **T2** Clicking a column heading sorts by it. A second click reverses the order, and a third clears the sort. An arrow shows the column and direction.
- **T3** An "Add" button opens a form in a dialog. Saving adds the row and closes the dialog.
- **T4** Each row has Edit and Delete. Edit opens the same form, filled in.
- **T5** Delete opens a confirmation that names the record and says what happens to its linked records, with counts (see D1 to D3). Nothing is deleted until it's confirmed.
- **T6** Clicking a row, outside its buttons, opens the record's page.
- **T7** When nothing matches the search or filter, the table says so and names what left nothing: "No contacts match "smith".", "No contacts match the Customers filter." or "No contacts match "smith" in Customers.". A table with no rows at all says "No contacts yet."
- **T8** Tables show 25 rows a page. Search, filter and sort apply to every row before the rows are split into pages. Under the table, "26 to 50 of 60" and Previous and Next buttons, with Previous disabled on the first page and Next on the last. A change to the search, filter or sort goes back to the first page. A new record goes to its place in the current sort, and the table shows the page it lands on.
- **T9** The heading row stays in place when the page scrolls.

### Deletion

- **D1** Deleting an organization deletes its deals and their activities. Its contacts stay, with no organization. The confirmation reads: "Delete Acme Corp? This also deletes its 3 deals and their 14 activities. Its 5 contacts stay, with no organization."
- **D2** Deleting a contact deletes the activities logged on them. Deals where they're the main contact stay, with no main contact. Activities logged on those deals stay on the deals.
- **D3** Deleting a deal deletes the activities logged on it.
- **D4** Counts of zero are left out of the message ("Delete Jane Doe? This also deletes their 4 activities." becomes "Delete Jane Doe?" when there are none). Messages use "their", not a guessed pronoun.
- **D5** After deleting a record from its own page, the app goes to that section's table.
