# Spec: Accountable

This spec describes Accountable as it stands today: what it's for, what it does, and how it's built. It's the authority on how the product behaves. This file is the summary of the whole product, with an index of the area files in `docs/specs/`, which hold the detail. Each change has its own intent and plan in `docs/changes/<branch name>/`, and when a change is done, the spec is updated so it describes the product with that change in: this summary and every area file the change affects. The look follows the brand skill (`.claude/skills/brand`), and the stack follows `docs/TECH_STACK.md`.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## The product

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for one person, running on their own computer: a private Salesforce that does the everyday CRM essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

It has five sections (Dashboard, Organizations, Contacts, Deals, Pipeline), a light mode and a dark mode, four kinds of record (Organization, Contact, Deal, Activity), realistic sample data so every screen looks alive the first time it starts, and commands to run it, test it, check it and reset its data (`npm run dev`, `npm test`, `npm run check`, `npm run seed`, `npm run api:types`).

### Users and systems

- One salesperson, using Accountable on their own computer every day. The rest of the sales team joins later.
- No other systems are involved yet.

### Constraints

- The technology in `docs/TECH_STACK.md`.
- It runs locally with one documented command that works on Mac, Linux and Windows, and needs no internet connection to use.
- The supported browser is the current Google Chrome on desktop, on a laptop or desktop screen, in the app's light or dark mode. Other browsers may work but aren't checked.
- Every change is kept: it's still there after a browser refresh, and every time the app starts it shows every change made before.
- One documented command resets the data to the sample data, to start again from scratch.

### Not in the product yet

Sign-in, user accounts or several users sharing the same data, and a record of who did what; making Accountable available beyond the computer it runs on; following the device's own dark mode setting; a layout for phones; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data.

## Index

| Area file | Holds |
|---|---|
| [specs/shell.md](specs/shell.md) | The app shell and the light and dark modes: General requirements G1 to G11 (top bar, saving, offline, money and dates, console, links, mode toggle), decisions 11 and 12 |
| [specs/records.md](specs/records.md) | What the Organizations, Contacts and Deals tables share, and deleting: Tables T1 to T9, Deletion D1 to D5, decision 8 |
| [specs/organizations.md](specs/organizations.md) | Organizations: O1 to O4 |
| [specs/contacts.md](specs/contacts.md) | Contacts: C1 to C6, decision 7 |
| [specs/deals.md](specs/deals.md) | Deals: DL1 to DL7, the stages and their probabilities, business rules R1 to R6, decisions 3 and 10 |
| [specs/pipeline.md](specs/pipeline.md) | The pipeline board: P1 to P9, the order on the board R7 and R8 |
| [specs/activities.md](specs/activities.md) | Activities and timelines: A1 to A5, business rules R9 to R12, decisions 2 and 4 |
| [specs/dashboard.md](specs/dashboard.md) | The dashboard: DB1 to DB9, decision 1 |
| [specs/data-and-api.md](specs/data-and-api.md) | The data model (every table and column) and the API (every route) |
| [specs/architecture.md](specs/architecture.md) | How it's built, run and tested: backend, frontend, colors as tokens, the mode, routes, commands, CI, the pre-commit hook, the subagents, the tests, decision 5 |
| [specs/sample-data.md](specs/sample-data.md) | The sample data, decision 6 |
| [specs/visual-design.md](specs/visual-design.md) | The visual design: the chosen mockup, surfaces and shape, typography, colors in both modes, the layout of each screen, states and tone, decision 9 |

Requirement IDs (G, T, O, C, DL, P, A, DB, D), business rule IDs (R1 to R12) and decision numbers (1 to 12) are unique across the whole spec, so a reference such as "T8" or "decision 12" means the same wherever it's written.

## Decisions

Points of behavior that were settled on purpose, each reviewed and approved, keeping the product simple. Each lives in the area file it belongs to, keeping its number:

| Decision | Area file |
|---|---|
| 1. The sales funnel leaves lost deals out. | [dashboard.md](specs/dashboard.md) |
| 2. A deal's activities follow its current main contact. | [activities.md](specs/activities.md) |
| 3. Moving a deal back out of Won or Lost keeps its close date. | [deals.md](specs/deals.md) |
| 4. System entries are read-only. | [activities.md](specs/activities.md) |
| 5. "Today" is the computer's local date. | [architecture.md](specs/architecture.md) |
| 6. Sample data is dated from the day it's created. | [sample-data.md](specs/sample-data.md) |
| 7. A contact has one name field. | [contacts.md](specs/contacts.md) |
| 8. Tables show 25 rows a page. | [records.md](specs/records.md) |
| 9. White text on Cerulean and Raspberry only at 14px semibold or larger. | [visual-design.md](specs/visual-design.md) |
| 10. A deal's value is capped at $1,000,000,000. | [deals.md](specs/deals.md) |
| 11. The mode is remembered by the browser, not the database. | [shell.md](specs/shell.md) |
| 12. Light mode is the default, and the device's setting is ignored. | [shell.md](specs/shell.md) |

## Requirements and business rules

Each requirement has an ID so plans and tests can refer to it. The business rules live in the backend, so they hold however a change is made: from the board, a form or a test. Both are in the area files above.

## Definition of done

A change is done when the product meets every requirement in this spec, with the spec updated for the change, `npm run check` passes, light mode still matches the chosen mockup and dark mode follows the dark colors in [specs/visual-design.md](specs/visual-design.md), and someone has used it end to end in Google Chrome the way a salesperson would: every section and action the change touches, each screen checked by eye in both modes, with no errors in the browser's console. Passing tests is necessary, but it isn't enough.
