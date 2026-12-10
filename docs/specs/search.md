# Search

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md). Requirement and decision numbers are shared across the whole spec. Each table also keeps its own search (T1 in [records.md](records.md)).

## Decisions

- **18. The top bar's search looks at names only.** It finds organizations, contacts and deals by their name, so the results stay short and obvious. A table's own search (T1) still matches any of its text columns.

## Requirements

### Search in the top bar

- **S1** The top bar has a search box on every page, with a search icon and the placeholder "Search records". Its accessible label is "Search organizations, contacts and deals".
- **S2** Typing two or more characters shows the results in a panel under the box, a moment after typing stops. A record matches when its name contains the typed text anywhere, with case ignored for every letter, accented ones included ("zé" finds "Zéphyr" and "ZÉPHYR"). The results are the same on SQLite and Postgres. Spaces at either end are ignored, and `%` and `_` match only themselves. With fewer than two characters, there's no panel.
- **S3** The results come in three groups, Organizations, Contacts and Deals, in that order, with up to 5 records each. A group with no matches is left out. Within a group, names that start with the typed text come first, then the rest, each part in alphabetical order. Each result shows an icon for its kind and its name, with the matched part in semibold, and a second line: an organization's industry, a contact's organization (or "No organization"), or a deal's organization and its stage chip.
- **S4** When nothing matches, the panel reads 'No records match "zeph".' If the search fails, it reads "Couldn't search. Try again." While the next results load, the panel keeps showing the last ones.
- **S5** The Down and Up arrows move through the results, and Enter opens the highlighted one. A click opens a result too. Opening a result goes to its page, clears the box and closes the panel. Escape closes the panel, and a second Escape clears the box. Clicking outside closes the panel and keeps the text.
- **S6** Every search asks the server, so it finds records a teammate has just added and leaves out ones just deleted.
