# Activities and timelines

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md). Requirement, rule and decision numbers are shared across the whole spec.

## Decisions

- **2. A deal's activities follow its current main contact.** If a deal's main contact changes, the deal's activities, including its earlier ones, show in the new contact's timeline and no longer in the old one (R10).
- **4. System entries are read-only.** Timeline entries the app writes by itself, such as "Moved from Proposal to Negotiation" or "Became a customer", can't be edited or deleted on their own. They go when their deal or contact is deleted (A5).

## Requirements

### Activities and timelines

- **A1** An activity has a type (Note, Call or Email), a description (required), when it happened (required, defaults to now), and optionally a follow-up date. A follow-up has a done mark.
- **A2** Activities are logged from a contact's or a deal's page, in a dialog. They can be edited and deleted from the timeline. Deleting one asks first.
- **A3** Timelines are newest first, by when the activity happened. Each entry shows its type's icon, its description, its date and time, who added it (AU8), and the record it was logged on when that isn't the page you're on (such as "on Acme renewal").
- **A4** An entry with a follow-up shows its date and a checkbox. Ticking it marks it done. An overdue follow-up shows its date in Raspberry, and a done one shows it struck through. A follow-up moved to a new date, or removed, is no longer done, unless the same change says it is.
- **A5** System entries are written by the app, with a distinct look and no edit or delete:
  - "Moved from Proposal to Negotiation" on the deal, whenever its stage changes, from the board or the form.
  - "Became a customer" on the contact, when a deal they're the main contact of moves to Won and they weren't already a customer.
  - "Deal created at Proposal" (or whichever stage it starts at) on the deal, when it's added.

## Business rules

These rules live in the backend, so they hold however a change is made: from the board, a form or a test.

### Timelines

- **R9** An activity is logged on exactly one record: a contact or a deal, never both and never neither.
- **R10** A contact's timeline is the activities logged on them plus the activities logged on the deals where they're currently the main contact.
- **R11** An organization's timeline is the activities logged on its contacts plus the activities logged on its deals. An activity logged on a deal of another organization isn't included, even when that deal's main contact works here.
- **R12** A follow-up is overdue when it isn't done and its date is before today, and due soon when its date is today or in the next 7 days.
