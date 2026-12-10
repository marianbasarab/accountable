# Contacts

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md). Requirement and decision numbers are shared across the whole spec.

## Decisions

- **7. A contact has one name field**, not separate first and last names. Tables sort by the full name.

## Requirements

### Contacts

- **C1** Columns: Name, Organization, Job title, Email, Phone, Status.
- **C2** A filter above the table shows All, Leads, Qualified or Customers, with a count on each. It works together with the search.
- **C3** Form fields: Name (required), Email (checked as an email address if given), Phone, Job title, Organization (optional, chosen from a searchable list), Status (required, defaults to Lead).
- **C4** The contact page shows their details and status, who added them and who last changed them (AU8), a link to their organization (or "No organization"), the deals where they're the main contact, and a timeline.
- **C5** The contact's timeline holds the activities logged on them and the activities logged on the deals where they're the main contact, newest first.
- **C6** "Log activity" on the contact page logs an activity on that contact.
