# Dashboard

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md). Requirement and decision numbers are shared across the whole spec.

## Decisions

- **1. The sales funnel leaves lost deals out.** The app keeps only a deal's current stage, not the furthest stage it reached, so the funnel counts open deals and deals won in the last 12 months (DB5). Storing the furthest stage can come later.

## Requirements

### Dashboard

- **DB1** Four figures, in the large panel at the top with the revenue chart (see "Layout of each screen" in [visual-design.md](visual-design.md)):
  - **Open pipeline**: the total value of open deals, with the number of deals.
  - **Expected revenue**: the sum of each open deal's value times its probability.
  - **Won in the last 12 months**: the total value of deals won, with the number of deals.
  - **Win rate**: deals won divided by deals won or lost in the last 12 months, as a percentage.
- **DB2** **Revenue won, line chart**: the value of deals won in each of the last 12 months, the current month last. A deal counts in the month of its close date.
- **DB3** **Deals won, bar chart**: the number of deals won in each of the same 12 months. It's a chart of its own, never combined with the line chart on a second axis.
- **DB4** **Open pipeline**: one horizontal bar split by open stage, each part as wide as that stage's share of the open value, in the stage colors, with 2px gaps between parts. Beneath it, a box for each open stage with its name, its value and its number of deals. The panel's subtitle gives the total, such as "$746,800 across 25 deals".
- **DB5** **Sales funnel**: for each stage from New to Won, the total value of the deals that have reached that stage or a later one, counting open deals and deals won in the last 12 months. Lost deals are left out (decision 1). Each step shows its value and the share of New's value that reached it.
- **DB6** **Follow-ups**: every follow-up not yet done whose date is before today or within the next 7 days. Overdue ones come first, oldest first, then the rest by date. Each row shows a checkbox, the type's icon, the description, the contact or deal it's logged on, and its due state: "3 days overdue", "Due today", "Due tomorrow" or "Due Thu, Mar 12". Ticking the checkbox marks it done and removes it from the list. When there are none, the panel says "No follow-ups due in the next 7 days".
- **DB7** **Recent activity**: the 10 newest timeline entries across every record, system entries included, each linked to its record and showing who added it (AU8).
- **DB8** Every figure and chart is worked out from the data each time the dashboard loads, so it reflects every change made elsewhere, by anyone on the team, such as a deal moved to Won or a new follow-up.
- **DB9** Chart tooltips show the month and the exact figure in dollars or deals.
