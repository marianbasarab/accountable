# Deals

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md). Requirement, rule and decision numbers are shared across the whole spec.

## Decisions

- **3. Moving a deal back out of Won or Lost keeps its close date.** The deal takes the new stage's probability, its close date stays as it was, so it may show as late until the date is changed, and a contact who became a customer stays a customer.
- **10. A deal's value is capped at $1,000,000,000.** Larger values are refused by the form and by the API, so no value can overflow the database.

## Requirements

### Deals

- **DL1** Columns: Name, Organization, Main contact, Stage, Value, Probability, Expected revenue, Close date.
- **DL2** Form fields: Name (required), Organization (required, chosen from a searchable list), Main contact (optional, chosen from a searchable list), Stage (required, defaults to New), Value in dollars (required, whole dollars, from 0 to 1,000,000,000, decision 10), Probability (required, 0 to 100), Close date (required).
- **DL3** In the form, choosing a stage fills in that stage's usual probability. It can then be changed by hand before saving.
- **DL4** A deal is late when its stage is not Won or Lost and its close date is before today. A late deal's row shows a "Late" chip beside its close date, in Raspberry.
- **DL5** The deal page shows its details, who added it and who last changed it (AU8), its organization and main contact as links, its expected revenue, and its timeline. A late deal shows how many days late it is.
- **DL6** "Log activity" on the deal page logs an activity on that deal.
- **DL7** The close date's label reads "Expected close" for open deals and "Closed" for Won and Lost deals.

## Business rules

These rules live in the backend, so they hold however a change is made: from the board, a form or a test.

### Stages and probability

| Stage | Usual probability | Open |
|---|---|---|
| New | 10% | yes |
| Qualified | 25% | yes |
| Proposal | 50% | yes |
| Negotiation | 75% | yes |
| Won | 100% | no |
| Lost | 0% | no |

- **R1** When a deal's stage changes and the request doesn't give a probability, the deal takes the new stage's usual probability. When the request gives one, that one is kept. A probability changed by hand without a stage change is kept.
- **R2** When a deal moves to Won or Lost from another stage, its close date becomes today, unless the same request sends a close date, which is then kept. It can be edited later. The deal form sends only the fields that changed, so a move to Won or Lost from the form gets today.
- **R3** When a deal moves to Won and has a main contact whose status isn't Customer, the contact becomes a Customer and a "Became a customer" entry is added to their timeline.
- **R4** Every stage change adds a "Moved from X to Y" system entry to the deal's timeline, timed now.
- **R5** Expected revenue is value times probability, divided by 100, rounded to the nearest dollar for display.
- **R6** A deal is late when it's open and its close date is before today.
