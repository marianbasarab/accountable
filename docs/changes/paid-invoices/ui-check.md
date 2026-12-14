## UI check of http://localhost:5173

Checked:
- **Paid invoices** at 1440x900 in light and dark: columns, default sort, total line, row link focus ring, opening a row, a search that leaves none, console and network.
- **Top bar** at 1280x720, 1440x900 and 1792x900 in both modes, at `/invoices/paid` and `/invoices/24`.
- **Invoices and Dashboard** at 1440x900, glanced at.

The app was left in light mode and signed in, as found.

### Broken

None.

### Off-brand

None.

### Nits

1. **Paid invoices:** only a no-match search was checked ("No invoices match." with Clear search, and "$0.00 paid across 0 invoices"). A search that matches some rows and the one-invoice wording were not.
2. **Paid invoices:** the empty state ("No paid invoices yet.") and a failed read (Try again) were not checked, since they need no paid invoices or a broken backend, which would change the data.
3. **Top bar:** today's date, "Dec 14, 2026", was measured, not the widest one ("Nov 30, 2026"), so the 8px-spare figure is judged from the gaps below.

### Looked right

- **Paid invoices, light, 1440:** title, search box, total line, then the table on a panel, with no Add button. Columns Number, Organization, Deal, Issued, Paid on, Days to pay, Total. Sorted by Paid on newest first with an arrow on that heading. Total line "$317,370.64 paid across 19 invoices", the amount in JetBrains Mono at weight 600 and the rest muted. The 19 rows match the Invoices filter's Paid count. Numbers, dates and money in JetBrains Mono, headings and body in Instrument Sans. Each row has one link to `/invoices/<id>` with a 2px Cerulean focus ring. Clicking INV-0024 opened `/invoices/24`, and Back returned.
- **Paid invoices, dark, 1440:** page `#04232E`, bar and panel `#0B3240`, ink Sea Mist, muted `#9AB1B8`, current pill Sea Green with Midnight text, as the spec's token table has it.
- **Console and network:** no console errors or warnings. Every request went to localhost, fonts included.
- **Top bar, both modes:**

  | Width | Links on one line | Wrapping or cut-off | Icons | Search box | Link padding | Gap from Bills to the search box |
  |---|---|---|---|---|---|---|
  | 1280 | 10 | none | hidden | 140px | 6px | 57px |
  | 1440 | 10 | none | hidden | 140px | 6px | 217px |
  | 1792 | 10 | none | shown | 180px | 12px | 161px |

  All ten links share a top edge, the bar's `scrollWidth` equals its `clientWidth`, and the date is `nowrap` and one line.
- **Current link:** one link has `aria-current` in both modes at all three widths: Paid invoices at `/invoices/paid`, Invoices at `/invoices/24`.
- **Invoices and Dashboard:** tables, chips, filter counts (All 33, Paid 19) and the bar all look right, with the right link marked.
