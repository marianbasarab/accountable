# Pipeline

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md). Requirement and rule numbers are shared across the whole spec.

## Requirements

### Pipeline

- **P1** Six columns, in order: New, Qualified, Proposal, Negotiation, Won, Lost. Each holds the cards of the deals at that stage, in their saved order.
- **P2** A card shows the deal's name, organization, value, probability, close date, and the main contact if there is one. A late card shows the "Late" chip.
- **P3** Dragging a card to another column changes the deal's stage. Dragging within a column changes its place. A card can be dropped anywhere in a column, and stays where it was dropped, also after a refresh.
- **P4** The card moves at once, before the server answers. If the server refuses the move, the card goes back and a message says the move wasn't saved. A card moved to Won or Lost keeps its close date until the server's answer brings today's, since only the backend decides what today is.
- **P5** The board header shows the total value and the total expected revenue of the open deals (New to Negotiation). Each column header shows its stage name, its number of deals, its total value and its expected revenue. All of these change as soon as a card moves.
- **P6** Won and Lost columns show their count and total value, which aren't part of the board's totals.
- **P7** Each column has an "Add deal" button that opens the deal form with the stage set to that column. The new card goes to the top of the column.
- **P8** Clicking a card, without dragging, opens the deal page.
- **P9** The board fits a 1440px-wide screen without scrolling sideways. On narrower screens it scrolls sideways, and each column scrolls on its own when its cards run past the screen.

## Business rules

These rules live in the backend, so they hold however a change is made: from the board, a form or a test.

### Order on the board

- **R7** Each deal has a position within its stage. A move names the deal, the stage it goes to and the index it's dropped at. The backend puts it there and renumbers the column's other deals from 0, in one transaction.
- **R8** A new deal goes to position 0 of its stage, and the rest of the column moves down one. A stage changed from the form puts the deal at position 0 of its new column.
