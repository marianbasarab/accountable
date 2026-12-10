# Spec: Accountable

This spec describes Accountable as it stands today: what it's for, what it does, and how it's built. It's the authority on how the product behaves. This file is the summary of the whole product, with an index of the area files in `docs/specs/`, which hold the detail. Each change has its own intent and plan in `docs/changes/<branch name>/`, and when a change is done, the spec is updated so it describes the product with that change in: this summary and every area file the change affects. The look follows the brand skill (`.claude/skills/brand`), and the stack follows `docs/TECH_STACK.md`.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## The product

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for a small team, shared on the web: a private Salesforce that does the everyday CRM essentials really well. Everyone signs in and works on the same records, and each record shows who added it. It should feel sharp, modern and professional, and be a pleasure to use.

It has a sign-in screen, five sections (Dashboard, Organizations, Contacts, Deals, Pipeline), a search box in the top bar that finds any organization, contact or deal by name, a menu under your initials with the theme (Light, Dark or System) and signing out, four kinds of record (Organization, Contact, Deal, Activity), realistic sample data so every screen looks alive the first time it starts, and commands to run it, build it, test it, check it and reset its data (`npm run dev`, `npm run dev:local`, `npm run build`, `npm start`, `npm test`, `npm run check`, `npm run seed`, `npm run api:types`).

### Users and systems

- A small sales team, each person signed in with their own account, using one shared Accountable on the web every day. Everyone can do everything (decision 13).
- Whoever runs Accountable for the team adds and removes people in Supabase's dashboard.
- Supabase holds the data, in Postgres, and the accounts, through Supabase Auth. Render runs the app, on its free plan.

### Constraints

- The technology in `docs/TECH_STACK.md`.
- It runs on Render as one web service, at its onrender.com address, and needs an internet connection to reach Supabase.
- It also runs on a developer's computer with one documented command that works on Mac, Linux and Windows: against Supabase when the settings are in `.env`, or in local mode, with no connection, when they aren't (decision 15).
- The tests and CI never reach Supabase or the internet, and need no secrets.
- The supported browser is the current Google Chrome on desktop, on a laptop or desktop screen, in the app's light or dark mode, chosen or following the device. Other browsers may work but aren't checked.
- Every change is kept: it's still there after a browser refresh, every time the app starts it shows every change made before, and everyone on the team sees it.
- One documented command resets the data to the sample data, to start again from scratch. It resets the shared data on Supabase only when asked by name (decision 19).

### Not in the product yet

Roles and permissions; signing up in the app, adding or removing people in the app, or changing your own name or password in it; signing in with Google or a magic link, and resetting a password; a history of every change, beyond who added a record and who last changed it; live updates while a page is open; moving data from a local SQLite file to Supabase; a layout for phones; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data.

## Index

| Area file | Holds |
|---|---|
| [specs/shell.md](specs/shell.md) | The app shell and the themes: General requirements G1 to G11 (top bar, saving, bundled files, money and dates, console, links, the menu under your initials, Light, Dark and System), decisions 11 and 12 |
| [specs/accounts.md](specs/accounts.md) | Signing in and the people: the sign-in screen, sessions, signing out, the API refusing the signed out, names and initials, who added and last changed each record, AU1 to AU9, decisions 13 to 17 |
| [specs/search.md](specs/search.md) | The search box in the top bar: S1 to S6, decision 18 |
| [specs/records.md](specs/records.md) | What the Organizations, Contacts and Deals tables share, and deleting: Tables T1 to T9, Deletion D1 to D5, decision 8 |
| [specs/organizations.md](specs/organizations.md) | Organizations: O1 to O4 |
| [specs/contacts.md](specs/contacts.md) | Contacts: C1 to C6, decision 7 |
| [specs/deals.md](specs/deals.md) | Deals: DL1 to DL7, the stages and their probabilities, business rules R1 to R6, decisions 3 and 10 |
| [specs/pipeline.md](specs/pipeline.md) | The pipeline board: P1 to P9, the order on the board R7 and R8 |
| [specs/activities.md](specs/activities.md) | Activities and timelines: A1 to A5, business rules R9 to R12, decisions 2 and 4 |
| [specs/dashboard.md](specs/dashboard.md) | The dashboard: DB1 to DB9, decision 1 |
| [specs/data-and-api.md](specs/data-and-api.md) | The data model (every table and column, migrations, row-level security) and the API (every route, and which need no sign-in) |
| [specs/architecture.md](specs/architecture.md) | How it's built, run and tested: backend, settings, checking the token, local mode, frontend, colors as tokens, the theme, signing in, routes, commands, running it as Render does, CI, the pre-commit hook, the subagents, the tests, decisions 5 and 19 |
| [specs/sample-data.md](specs/sample-data.md) | The sample data, decision 6 |
| [specs/visual-design.md](specs/visual-design.md) | The visual design: the chosen mockup, surfaces and shape, typography, colors in both modes, the layout of each screen, states and tone, decision 9 |

Requirement IDs (G, AU, S, T, O, C, DL, P, A, DB, D), business rule IDs (R1 to R12) and decision numbers (1 to 19) are unique across the whole spec, so a reference such as "T8" or "decision 12" means the same wherever it's written.

## Decisions

Points of behavior that were settled on purpose, each reviewed and approved, keeping the product simple. Each lives in the area file it belongs to, keeping its number:

| Decision | Area file |
|---|---|
| 1. The sales funnel leaves lost deals out. | [dashboard.md](specs/dashboard.md) |
| 2. A deal's activities follow its current main contact. | [activities.md](specs/activities.md) |
| 3. Moving a deal back out of Won or Lost keeps its close date. | [deals.md](specs/deals.md) |
| 4. System entries are read-only. | [activities.md](specs/activities.md) |
| 5. "Today" is the date in the team's time zone. | [architecture.md](specs/architecture.md) |
| 6. Sample data is dated from the day it's created. | [sample-data.md](specs/sample-data.md) |
| 7. A contact has one name field. | [contacts.md](specs/contacts.md) |
| 8. Tables show 25 rows a page. | [records.md](specs/records.md) |
| 9. White text on Cerulean and Raspberry only at 14px semibold or larger. | [visual-design.md](specs/visual-design.md) |
| 10. A deal's value is capped at $1,000,000,000. | [deals.md](specs/deals.md) |
| 11. The theme is remembered by the browser, not the database. | [shell.md](specs/shell.md) |
| 12. System is the default. | [shell.md](specs/shell.md) |
| 13. Everyone can do everything. | [accounts.md](specs/accounts.md) |
| 14. Accountable keeps its own copy of each person's name. | [accounts.md](specs/accounts.md) |
| 15. Local mode is for development and tests only. | [accounts.md](specs/accounts.md) |
| 16. Changes from teammates show on the next load, and the last save wins. | [accounts.md](specs/accounts.md) |
| 17. Renumbering the board isn't a change to the other deals. | [accounts.md](specs/accounts.md) |
| 18. The top bar's search looks at names only. | [search.md](specs/search.md) |
| 19. `npm run seed` resets Supabase only when asked by name. | [architecture.md](specs/architecture.md) |

## Requirements and business rules

Each requirement has an ID so plans and tests can refer to it. The business rules live in the backend, so they hold however a change is made: from the board, a form or a test. Both are in the area files above.

## Definition of done

A change is done when the product meets every requirement in this spec, with the spec updated for the change, `npm run check` passes, light mode still matches the chosen mockup and dark mode follows the dark colors in [specs/visual-design.md](specs/visual-design.md), and someone has used it end to end in Google Chrome the way a salesperson would, signed in, both in local mode and with the built app (`npm start`) against Supabase: every section and action the change touches, each screen, the sign-in screen included, checked by eye in both modes, with no errors in the browser's console. Passing tests is necessary, but it isn't enough.
