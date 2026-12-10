# Sample data

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md). Decision numbers are shared across the whole spec.

## Decisions

- **6. Sample data is dated from the day it's created.** The charts are full on that day. Months later the older months empty out, and `npm run seed` brings the dates up to today (on Supabase only when asked by name, decision 19).

## Sample data

Created by `crm/seed.py`, the same every time for a given day.

- **20 organizations** across at least six industries (software, manufacturing, healthcare, retail, logistics, finance, education), with plausible made-up names and websites on `.example` domains.
- **60 contacts**: about 25 leads, 15 qualified and 20 customers. About 6 have no organization.
- **50 deals**: about 25 open, spread over the four open stages; about 17 won, spread over the last 12 months so every month has at least one; about 8 lost. At least 4 open deals are late, and the rest close over the next three months. Values from $2,000 to $120,000. Every deal has an organization, and most have a main contact from that organization.
- **150 activities**: a mix of notes, calls and emails over the last 12 months, on contacts and on deals, with stage-change entries that match each deal's stage. About 5 follow-ups are overdue, about 6 are due in the next 7 days, some later, and some done.
- Every won deal's main contact is a customer.
- No one added the sample data: every sample record and activity has no `created_by` or `updated_by`, and shows "Sample data" where a name would be (AU8). It's loaded into an empty database when the backend starts, Supabase's included, so the team's first sign-in shows a full app.
- It holds no people. In local mode, the two stand-in people, Sam Rivera and Jo Chen, are added to `users` the first time each signs in (decision 15).
