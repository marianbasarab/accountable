# Spec: Accountable

This spec describes Accountable as it stands today: what it's for, what it does, and how it's built. It's the authority on how the product behaves. Each change has its own intent and plan in `docs/changes/<branch name>/`, and when a change is done, this spec is updated so it describes the product with that change in. The look follows the brand skill (`.claude/skills/brand`), and the stack follows `docs/TECH_STACK.md`.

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

## Decisions

Points of behavior that were settled on purpose, each reviewed and approved, keeping the product simple.

1. **The sales funnel leaves lost deals out.** The app keeps only a deal's current stage, not the furthest stage it reached, so the funnel counts open deals and deals won in the last 12 months (DB5). Storing the furthest stage can come later.
2. **A deal's activities follow its current main contact.** If a deal's main contact changes, the deal's activities, including its earlier ones, show in the new contact's timeline and no longer in the old one (R10).
3. **Moving a deal back out of Won or Lost keeps its close date.** The deal takes the new stage's probability, its close date stays as it was, so it may show as late until the date is changed, and a contact who became a customer stays a customer.
4. **System entries are read-only.** Timeline entries the app writes by itself, such as "Moved from Proposal to Negotiation" or "Became a customer", can't be edited or deleted on their own. They go when their deal or contact is deleted (A5).
5. **"Today" is the computer's local date.** Late deals, overdue follow-ups, the 12-month window and close dates set on Won or Lost all use it. A deployed version will need a time zone setting.
6. **Sample data is dated from the day it's created.** The charts are full on that day. Months later the older months empty out, and `npm run seed` brings the dates up to today.
7. **A contact has one name field**, not separate first and last names. Tables sort by the full name.
8. **Tables show 25 rows a page** (T8). Search, filter and sort work on every row, and the page then shows its 25.
9. **White text on Cerulean and Raspberry only at 14px semibold or larger.** It's below the usual contrast target for small text (3.96:1 and 3.62:1 against 4.5:1), so small labels use tinted chips with dark text instead (see "Colors"). It holds in both modes, as the solid fills are the same in each.
10. **A deal's value is capped at $1,000,000,000.** Larger values are refused by the form and by the API, so no value can overflow the database.
11. **The mode is remembered by the browser, not the database.** It's a display preference, not business data, so it lives in the browser's local storage. It needs no API, it's known before the page first draws so the screen never flashes light, and `npm run seed` leaves it alone. Another browser on the same computer starts in light mode.
12. **Light mode is the default, and the device's setting is ignored.** The app opens in light mode until dark is chosen, whatever the computer's own dark mode is set to. Following the device can come later.

## Requirements

Each requirement has an ID so plans and tests can refer to it.

### General

- **G1** The app opens on the Dashboard. A top bar links to the five sections and shows which one is open.
- **G8** The top bar has an "Add deal" button on every page, which opens the deal form. A deal added through the deal form, from anywhere, takes the Deals table to the page it lands on (T8).
- **G2** Every change is saved to the database at once. It's still there after a browser refresh and after the app restarts.
- **G3** The app works with no internet connection: fonts and every library are bundled, with nothing loaded from a CDN.
- **G4** Money is shown in US dollars with the currency, such as `$48,500`. Large totals on the dashboard can be shortened, such as `$1.2M`, with the full figure in a tooltip.
- **G5** Dates are shown as `Mar 4, 2026`. Timeline times are shown as `Mar 4, 2026, 2:30 PM`.
- **G6** The browser's console shows no errors or warnings during normal use.
- **G7** Every record name in a table, a timeline or a card links to that record's page.
- **G9** The top bar has a mode toggle on every page: a round icon button just left of "Add deal", showing a moon in light mode and a sun in dark mode. Its tooltip and accessible label say what it does: "Switch to dark mode" or "Switch to light mode". Clicking it, or pressing Enter or Space on it, switches the whole app at once, with no reload, and keeps the page, its scroll position and any typed text as they were.
- **G10** The app opens in light mode (decision 12). The chosen mode is remembered (decision 11): it's still in place after a refresh, on every page, and after the app restarts. The page draws in the remembered mode from the first frame, with no flash of the other one. If the browser's storage is unavailable or holds something unexpected, the app opens in light mode with no error.
- **G11** Everything follows the mode: the top bar, panels, tables, cards, the pipeline board, forms, dialogs and confirmations, menus, pickers, tooltips, short confirmations, the loading placeholders, the charts and their tooltips, and the browser's own controls (scrollbars, native selects and date inputs).

### Tables (Organizations, Contacts, Deals)

- **T1** A search box filters rows as you type, matching any text column, case ignored.
- **T2** Clicking a column heading sorts by it. A second click reverses the order, and a third clears the sort. An arrow shows the column and direction.
- **T3** An "Add" button opens a form in a dialog. Saving adds the row and closes the dialog.
- **T4** Each row has Edit and Delete. Edit opens the same form, filled in.
- **T5** Delete opens a confirmation that names the record and says what happens to its linked records, with counts (see D1 to D3). Nothing is deleted until it's confirmed.
- **T6** Clicking a row, outside its buttons, opens the record's page.
- **T7** When nothing matches the search or filter, the table says so and names what left nothing: "No contacts match "smith".", "No contacts match the Customers filter." or "No contacts match "smith" in Customers.". A table with no rows at all says "No contacts yet."
- **T8** Tables show 25 rows a page. Search, filter and sort apply to every row before the rows are split into pages. Under the table, "26 to 50 of 60" and Previous and Next buttons, with Previous disabled on the first page and Next on the last. A change to the search, filter or sort goes back to the first page. A new record goes to its place in the current sort, and the table shows the page it lands on.
- **T9** The heading row stays in place when the page scrolls.

### Organizations

- **O1** Columns: Name, Industry, Website, Contacts (count), Open deals (count), Open pipeline (value).
- **O2** Form fields: Name (required), Website, Industry, Notes.
- **O3** The organization page shows its details and notes, a list of its contacts, a list of its deals, and a timeline.
- **O4** The organization's timeline holds every activity logged on its contacts and every activity logged on its deals, newest first, each shown once.

### Contacts

- **C1** Columns: Name, Organization, Job title, Email, Phone, Status.
- **C2** A filter above the table shows All, Leads, Qualified or Customers, with a count on each. It works together with the search.
- **C3** Form fields: Name (required), Email (checked as an email address if given), Phone, Job title, Organization (optional, chosen from a searchable list), Status (required, defaults to Lead).
- **C4** The contact page shows their details and status, a link to their organization (or "No organization"), the deals where they're the main contact, and a timeline.
- **C5** The contact's timeline holds the activities logged on them and the activities logged on the deals where they're the main contact, newest first.
- **C6** "Log activity" on the contact page logs an activity on that contact.

### Deals

- **DL1** Columns: Name, Organization, Main contact, Stage, Value, Probability, Expected revenue, Close date.
- **DL2** Form fields: Name (required), Organization (required, chosen from a searchable list), Main contact (optional, chosen from a searchable list), Stage (required, defaults to New), Value in dollars (required, whole dollars, from 0 to 1,000,000,000, decision 10), Probability (required, 0 to 100), Close date (required).
- **DL3** In the form, choosing a stage fills in that stage's usual probability. It can then be changed by hand before saving.
- **DL4** A deal is late when its stage is not Won or Lost and its close date is before today. A late deal's row shows a "Late" chip beside its close date, in Raspberry.
- **DL5** The deal page shows its details, its organization and main contact as links, its expected revenue, and its timeline. A late deal shows how many days late it is.
- **DL6** "Log activity" on the deal page logs an activity on that deal.
- **DL7** The close date's label reads "Expected close" for open deals and "Closed" for Won and Lost deals.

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

### Activities and timelines

- **A1** An activity has a type (Note, Call or Email), a description (required), when it happened (required, defaults to now), and optionally a follow-up date. A follow-up has a done mark.
- **A2** Activities are logged from a contact's or a deal's page, in a dialog. They can be edited and deleted from the timeline. Deleting one asks first.
- **A3** Timelines are newest first, by when the activity happened. Each entry shows its type's icon, its description, its date and time, and the record it was logged on when that isn't the page you're on (such as "on Acme renewal").
- **A4** An entry with a follow-up shows its date and a checkbox. Ticking it marks it done. An overdue follow-up shows its date in Raspberry, and a done one shows it struck through. A follow-up moved to a new date, or removed, is no longer done, unless the same change says it is.
- **A5** System entries are written by the app, with a distinct look and no edit or delete:
  - "Moved from Proposal to Negotiation" on the deal, whenever its stage changes, from the board or the form.
  - "Became a customer" on the contact, when a deal they're the main contact of moves to Won and they weren't already a customer.
  - "Deal created at Proposal" (or whichever stage it starts at) on the deal, when it's added.

### Dashboard

- **DB1** Four figures, in the large panel at the top with the revenue chart (see "Layout of each screen"):
  - **Open pipeline**: the total value of open deals, with the number of deals.
  - **Expected revenue**: the sum of each open deal's value times its probability.
  - **Won in the last 12 months**: the total value of deals won, with the number of deals.
  - **Win rate**: deals won divided by deals won or lost in the last 12 months, as a percentage.
- **DB2** **Revenue won, line chart**: the value of deals won in each of the last 12 months, the current month last. A deal counts in the month of its close date.
- **DB3** **Deals won, bar chart**: the number of deals won in each of the same 12 months. It's a chart of its own, never combined with the line chart on a second axis.
- **DB4** **Open pipeline**: one horizontal bar split by open stage, each part as wide as that stage's share of the open value, in the stage colors, with 2px gaps between parts. Beneath it, a box for each open stage with its name, its value and its number of deals. The panel's subtitle gives the total, such as "$746,800 across 25 deals".
- **DB5** **Sales funnel**: for each stage from New to Won, the total value of the deals that have reached that stage or a later one, counting open deals and deals won in the last 12 months. Lost deals are left out (decision 1). Each step shows its value and the share of New's value that reached it.
- **DB6** **Follow-ups**: every follow-up not yet done whose date is before today or within the next 7 days. Overdue ones come first, oldest first, then the rest by date. Each row shows a checkbox, the type's icon, the description, the contact or deal it's logged on, and its due state: "3 days overdue", "Due today", "Due tomorrow" or "Due Thu, Mar 12". Ticking the checkbox marks it done and removes it from the list. When there are none, the panel says "No follow-ups due in the next 7 days".
- **DB7** **Recent activity**: the 10 newest timeline entries across every record, system entries included, each linked to its record.
- **DB8** Every figure and chart is worked out from the data each time the dashboard loads, so it reflects every change made elsewhere, such as a deal moved to Won or a new follow-up.
- **DB9** Chart tooltips show the month and the exact figure in dollars or deals.

### Deletion

- **D1** Deleting an organization deletes its deals and their activities. Its contacts stay, with no organization. The confirmation reads: "Delete Acme Corp? This also deletes its 3 deals and their 14 activities. Its 5 contacts stay, with no organization."
- **D2** Deleting a contact deletes the activities logged on them. Deals where they're the main contact stay, with no main contact. Activities logged on those deals stay on the deals.
- **D3** Deleting a deal deletes the activities logged on it.
- **D4** Counts of zero are left out of the message ("Delete Jane Doe? This also deletes their 4 activities." becomes "Delete Jane Doe?" when there are none). Messages use "their", not a guessed pronoun.
- **D5** After deleting a record from its own page, the app goes to that section's table.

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

### Order on the board

- **R7** Each deal has a position within its stage. A move names the deal, the stage it goes to and the index it's dropped at. The backend puts it there and renumbers the column's other deals from 0, in one transaction.
- **R8** A new deal goes to position 0 of its stage, and the rest of the column moves down one. A stage changed from the form puts the deal at position 0 of its new column.

### Timelines

- **R9** An activity is logged on exactly one record: a contact or a deal, never both and never neither.
- **R10** A contact's timeline is the activities logged on them plus the activities logged on the deals where they're currently the main contact.
- **R11** An organization's timeline is the activities logged on its contacts plus the activities logged on its deals. An activity logged on a deal of another organization isn't included, even when that deal's main contact works here.
- **R12** A follow-up is overdue when it isn't done and its date is before today, and due soon when its date is today or in the next 7 days.

## Data model

SQLite, through SQLAlchemy Core table definitions in the backend, with foreign keys turned on for every connection. Every table has an integer `id` primary key and `created_at` and `updated_at` timestamps.

**organizations**

| Column | Type | Rules |
|---|---|---|
| name | text | required |
| website | text | optional |
| industry | text | optional |
| notes | text | optional |

**contacts**

| Column | Type | Rules |
|---|---|---|
| name | text | required |
| email | text | optional |
| phone | text | optional |
| job_title | text | optional |
| organization_id | integer | optional, references organizations, set to null when it's deleted |
| status | text | `lead`, `qualified` or `customer`, required |

**deals**

| Column | Type | Rules |
|---|---|---|
| name | text | required |
| organization_id | integer | required, references organizations, deleted with it |
| contact_id | integer | optional, the main contact, references contacts, set to null when it's deleted |
| stage | text | `new`, `qualified`, `proposal`, `negotiation`, `won` or `lost`, required |
| value | integer | whole US dollars, 0 to 1,000,000,000 |
| probability | integer | 0 to 100 |
| close_date | date | required, expected or actual |
| position | integer | order within its stage, from 0 |

**activities**

| Column | Type | Rules |
|---|---|---|
| type | text | `note`, `call`, `email` or `system` |
| description | text | required |
| occurred_at | datetime | required |
| contact_id | integer | references contacts, deleted with it |
| deal_id | integer | references deals, deleted with it |
| follow_up_date | date | optional, never set on system entries |
| follow_up_done | boolean | false by default |

A check constraint makes exactly one of `contact_id` and `deal_id` set. The deletes in D1 to D3 come from these foreign key rules, and the backend also does them in one transaction so they don't depend on the database alone.

Indexes on every foreign key, on `deals(stage, position)`, on `activities(occurred_at)` and on `activities(follow_up_date)`.

## API

A JSON API under `/api`, served by FastAPI. Requests and responses are checked with Pydantic models, and errors come back as `{"detail": "..."}` with a 4xx status. Dates are `YYYY-MM-DD` and times are ISO 8601.

| Method and path | Does |
|---|---|
| `GET /api/organizations` | lists every organization, with contact count, open deal count and open pipeline value |
| `POST /api/organizations` | adds one |
| `GET /api/organizations/{id}` | one organization, with its contacts and deals |
| `PATCH /api/organizations/{id}` | edits one |
| `GET /api/organizations/{id}/delete-preview` | counts of what deleting it would delete or unlink |
| `DELETE /api/organizations/{id}` | deletes it, as D1 says |
| `GET /api/organizations/{id}/timeline` | its timeline, as R11 says |
| `GET /api/contacts?status=` | lists contacts, with organization name, optionally one status |
| `POST`, `GET`, `PATCH`, `DELETE /api/contacts/{id}`, `GET .../delete-preview`, `GET .../timeline` | as for organizations; the contact includes the deals where they're the main contact |
| `GET /api/deals` | lists deals, with organization and contact names, expected revenue and whether each is late |
| `POST`, `GET`, `PATCH`, `DELETE /api/deals/{id}`, `GET .../delete-preview`, `GET .../timeline` | as for organizations |
| `POST /api/deals/{id}/move` | `{stage, index}`: moves a deal on the board (R1 to R4, R7), returns the deal |
| `POST /api/contacts/{id}/activities`, `POST /api/deals/{id}/activities` | logs an activity |
| `PATCH /api/activities/{id}`, `DELETE /api/activities/{id}` | edits or deletes an activity; refused for system entries, except for marking a follow-up done |
| `GET /api/dashboard` | every dashboard figure in one response: tiles, the 12 months, stages, funnel, follow-ups and recent activity |
| `GET /api/health` | `{"status": "ok"}`, to check the backend is up |
| `POST /api/test/reset` | reloads the sample data; only exists when `ACCOUNTABLE_TEST=1`, for the end-to-end tests |

The backend decides what "today" is (decision 5) and sends it in the dashboard response, so the frontend never works out late or overdue on its own clock. List responses include `is_late` for deals and `is_overdue` for follow-ups.

## Architecture

### Backend (`backend/`)

- FastAPI app, run by Uvicorn on port 8000 in development.
- Code is grouped by business area, so a later area (such as ERP) sits beside the CRM without touching it: a small shared `core/` (settings, today's date, the database connection) and one package per area. Today there's one area, `crm/`.
- `core/config.py`: settings from the environment. `ACCOUNTABLE_DB` points the database elsewhere (the tests use their own file), `ACCOUNTABLE_TODAY` fixes today's date as `YYYY-MM-DD` for tests, and `ACCOUNTABLE_TEST=1` turns on the reset endpoint. `today()` is the only place the app reads the date.
- `core/db.py`: the one shared SQLAlchemy metadata every area's tables join, the engine and a connection per request. The database file is `data/accountable.db` by default, git-ignored.
- `main.py` mounts each area's routers under `/api` and turns validation errors into plain sentences, such as "Name is required". `openapi.py` writes the OpenAPI document for `npm run api:types`, and `testing.py` holds the reset endpoint.
- In `crm/`, one module per kind of record holds its routes, its queries and its delete rules; the business rules shared across records are plain functions in `crm/rules.py`, so pytest can test them directly. No service, repository or base classes.
- On start, if the database file is new or empty, the backend creates the tables and loads the sample data.
- `crm/seed.py`: builds the sample data, deterministic from a fixed random seed with dates relative to today. `npm run seed` drops every table, creates them again and loads it.

### Frontend (`frontend/`)

- React, TypeScript and Vite. In development, Vite serves on port 5173 and passes `/api` to the backend.
- Shared UI in `src/components/` and `src/lib/`, and one folder per feature in `src/features/`, mirroring the backend's areas. Each feature folder holds its pages, its form and its data hooks.
- The API's TypeScript types are generated from FastAPI's OpenAPI document (`npm run api:types`), never written by hand.
- Libraries, chosen as popular and well supported:
  - **React Router** for the pages.
  - **TanStack Query** for loading and saving data. After a change it refreshes the queries that depend on it, so timelines, counts and the dashboard stay current.
  - **TanStack Table** for search, sorting, pages and the table columns. Every row is loaded once, and search, sort and pages are worked out in the browser.
  - **dnd-kit** (`@dnd-kit/core` and `@dnd-kit/sortable`) for the pipeline.
  - **Recharts** for the line and bar charts. The funnel and the open pipeline bar are plain styled elements, as in the mockup.
  - **Radix UI** primitives for dialogs, confirmation dialogs, menus, popovers, checkboxes and tooltips, which handle focus and the keyboard. Stage, status and activity type use a native select or radio buttons.
  - **cmdk** for the searchable organization and contact pickers.
  - **React Hook Form** with **Zod** for forms and their checks.
  - **date-fns** for dates, **lucide-react** for icons, **Sonner** for short confirmations ("Deal saved").
  - **Tailwind CSS** with the brand's colors, fonts and radii as theme tokens.
  - **Fontsource** packages for Instrument Sans, Instrument Serif and JetBrains Mono, so the fonts work offline.

- **Colors live in one place**, `src/styles.css`, as tokens named for their role: `ink` and `ink-muted`; the surfaces `page`, `panel`, `raised`, `picker`, `field`, `well`, `ghost` and `ghost-hover`, `row-hover`, `divider`, `faint`, `icon-bg`, `input-line`, `checkbox-line`, `chart-cursor`, `overlay` and `focus`; each brand color's `-tint` and `-ink`; `stage-{id}`, `stage-{id}-tint` and `stage-{id}-ink` for the six stages; and the `shadow-*` shapes. The brand colors themselves (`sea-green`, `marigold`, `coral`, `cerulean`, `raspberry`, `midnight`, `sea-mist`) keep their names and values in both modes, for solid fills and the text on them. The light values are the theme's defaults, and the dark values redefine the same tokens under `html[data-theme="dark"]`, in the same file. Tailwind writes shadow values into its `shadow-*` classes, so components use `shadow-(--shadow-card)` and the like, which read the token. `index.html` links the stylesheet itself, so it blocks the first frame in development as in a build. `tokens.test.ts` fails on any color written outside `styles.css`, and `styles.test.ts` checks the contrast pairs below. Components, charts, the stage and status lists and the logo use the tokens only: no color values in TypeScript, no Tailwind `dark:` classes, no per-component overrides. The page sets `color-scheme` to match the mode, so the browser's own controls follow it.
- **The mode** is the `data-theme` attribute on `<html>`, `light` or `dark`. A few lines of script in `index.html`, before the app loads, read it from local storage (key `accountable-theme`) and set it, so the first frame is drawn in the right mode (G10). `src/lib/theme.ts` reads, switches and saves the mode, and the toggle in the top bar uses it. Dark mode adds no dependency.

| Route | Page |
|---|---|
| `/` | Dashboard |
| `/organizations`, `/organizations/:id` | Organizations table, organization page |
| `/contacts`, `/contacts/:id` | Contacts table, contact page |
| `/deals`, `/deals/:id` | Deals table, deal page |
| `/pipeline` | Pipeline board |

An unknown route shows a short "Page not found" with a link to the dashboard, and so does a record that no longer exists.

### Commands

| Command | Does |
|---|---|
| `npm run dev` | installs whatever is missing, then starts the backend and the frontend together, using `concurrently`, and prints the address to open |
| `npm test` | runs pytest, Vitest and Playwright Test in turn, stops at the first suite that fails and exits non-zero; pytest and Vitest each fail below 80% unit test coverage; `npm run test:api`, `test:web` and `test:e2e` run one part |
| `npm run check` | runs every check in turn and exits non-zero if any fails, listing which passed and which failed: Prettier and ESLint (recommended TypeScript, React Hooks and accessibility rules) on the frontend and its end-to-end tests, ruff format and ruff check on the backend, a cyclomatic complexity of at most 15 per function (ESLint's `complexity`, ruff's C901), tsc and ty, gitleaks over the working tree and the git history (the git-ignored `.env`, installed packages and build output are allowed), then `npm test`. `npm run check:quick` does the same without the end-to-end tests |
| `npm run format` | fixes the formatting with Prettier and ruff format |
| `npm run seed` | resets the database to the sample data |
| `npm run api:types` | after an API change, regenerates `frontend/src/api/openapi.json` and its TypeScript types; a pytest fails if they're out of date |

GitHub Actions (`.github/workflows/ci.yml`) runs one job, `check`, on every push to any branch: it installs gitleaks (checked against the release's checksums) and scans the working tree and the whole history first, so a leaked secret fails the run straight away, then installs Node 26 and the latest uv and runs `npm run check`, with the Google Chrome already on the runner. In CI, Playwright also writes an HTML report with the failed tests' traces, uploaded as the `playwright-report` artifact when the run fails. It needs no secrets.

`npm install` also installs a lefthook pre-commit hook (`lefthook.yml`): it formats the staged files and stages the result, then runs ESLint and ruff check on them, tsc or ty when frontend or backend files are staged, and gitleaks on the staged changes. It leaves the tests to `npm run check`, so a commit takes a few seconds.

Two Claude Code subagents live in `.claude/agents/`, both on Sonnet, and neither changes code:

- **reviewer** reviews a branch against `main` with `docs/REVIEW.md` and reports its findings by severity: Important, other findings, at most five nits, then a line for each pass. It has Read, Grep, Glob and Bash. A PreToolUse hook in its file (`.claude/hooks/read-only-bash.mjs`) lets its Bash run only commands that read: git subcommands such as diff, log, show, grep, status and blame; `git branch`, `tag`, `remote`, `stash` and `worktree` only to list; and grep, rg, cat, head, tail, ls, find (without `-exec` or `-delete`) and `sed -n` over line ranges. It refuses anything else, output redirected into a file, command substitution, environment variables set before a command, and any command it can't parse.
- **ui-check** opens the running app (`npm run dev`, port 5173) with the Playwright MCP server (`.mcp.json`). It checks every route above, plus an unknown one, in light and dark mode at 1440 by 900, and saves a full-page screenshot of each in the git-ignored `.playwright-mcp/`. It then checks each page against the brand skill, which is preloaded, and this spec's visual design, and reads the console and the network requests. It reports what's broken, what's off-brand and what differs from the spec. It has Read, Grep, Glob and the Playwright browser tools, with no edit or shell tools. It may open dialogs and menus, but it doesn't submit, save, delete or drag, so the data stays as it was.

`docs/STATUS.md` says how to run the app.

## Sample data

Created by `crm/seed.py`, the same every time for a given day.

- **20 organizations** across at least six industries (software, manufacturing, healthcare, retail, logistics, finance, education), with plausible made-up names and websites on `.example` domains.
- **60 contacts**: about 25 leads, 15 qualified and 20 customers. About 6 have no organization.
- **50 deals**: about 25 open, spread over the four open stages; about 17 won, spread over the last 12 months so every month has at least one; about 8 lost. At least 4 open deals are late, and the rest close over the next three months. Values from $2,000 to $120,000. Every deal has an organization, and most have a main contact from that organization.
- **150 activities**: a mix of notes, calls and emails over the last 12 months, on contacts and on deals, with stage-change entries that match each deal's stage. About 5 follow-ups are overdue, about 6 are due in the next 7 days, some later, and some done.
- Every won deal's main contact is a customer.

## Visual design

The brand skill takes priority over anything here. There are two modes, light and dark. They share every layout, size, font and shape below and differ only in color.

### Chosen mockup

Mockup B, "Top bar and stage tints": `docs/mockups/mockup-b.html`, with its screenshot in `docs/mockups/mockup-b.png`. The app follows its layout and styles. The mockup is light, and light mode matches it; dark mode keeps its layout with the dark colors below. `e2e/mockup.spec.ts` writes screenshots of the dashboard and pipeline in both modes to `test-results/mockup/` to compare by eye.

What it brings:

- A floating white top bar instead of a sidebar, which gives the dashboard and the six pipeline columns the full width of the screen.
- A large revenue panel at the top of the dashboard: revenue won in the last 12 months as a large figure with the line chart beside it, and open pipeline, expected revenue and win rate beside the figure.
- Pipeline columns tinted in their stage's color, so the stages read at a glance, and a probability bar on each open card.

Where the mockup and this spec differ, this spec wins:

- The mockup's top bar has a "Search records" box. There's no search across every record; each table has its own search (T1). The top bar keeps the "Add deal" button (G8).
- The mockup shows 5 entries in recent activity; the app shows 10 (DB7).
- The mockup loads its fonts from Google Fonts; the app bundles them (G3).
- The mockup's charts show their hover text with the browser's plain tooltip; the app uses styled tooltips (DB9).

### Surfaces and shape

- Light mode: page background `#F0F4F5`, white panels and cards.
- Dark mode, from the brand: page background `#04232E`, black (`#000000`) panels and cards. Things that float above a panel (dialogs, menus, tooltips, short confirmations and a card being dragged) use a raised surface, `#0B2E3A`, so their edge shows without an outline. A picker's list opens over a dialog, so it sits a step higher, on `#12313B`. Dialogs dim the page behind them with Midnight at 30% in light mode and black at 60% in dark mode.
- Panels and cards are rounded (16px for panels, 12px for cards, 8px for inputs and buttons) with no outline. In light mode a soft shadow (`0 1px 2px rgba(7,59,76,0.06), 0 4px 16px rgba(7,59,76,0.06)`) lifts them off the page. In dark mode the shadows are black and barely show, so panels stand out by being darker than the page.
- No border on one edge of a panel and no line across the top of the page. Rows in a table are separated by spacing and a light row tint on hover rather than heavy lines; a faint divider (`#E3EAEC`, `#17323C` in dark mode) is allowed between rows.
- Gradients are used sparingly, at most a faint fill under the revenue line.
- Content is laid out on a 12-column grid with 24px gaps, below the top bar, for screens from 1280px to 1920px wide.

### Typography

- Instrument Sans for headings and body: page titles 28px semibold, panel titles 18px semibold, body and tables 14px regular, labels and captions 12px medium.
- JetBrains Mono, with tabular figures, for money, counts, percentages and dates in tables, tiles and cards, so columns of figures line up.
- Instrument Serif for one accent only, such as the date line under the dashboard title. Never for labels or figures.

### Colors

The brand colors fill buttons, chips' markers, chart lines and bars, stage markers and probability bars the same way in both modes:

| Role | Color | Text on it |
|---|---|---|
| Primary action, Won, positive figures | Sea Green `#06D6A0` | Midnight |
| Secondary | Marigold `#FFC145` | Midnight |
| Tertiary | Coral `#F78C6B` | Midnight |
| Information | Cerulean `#118AB2` | white |
| Late, overdue, delete | Raspberry `#EF476F` | white |

Ink, the color of text, changes with the mode. Each dark mode ink is at least 4.5:1 on every dark surface: the page, black panels, the raised surface and the grey boxes.

| Role | Light mode | Dark mode |
|---|---|---|
| Ink | Midnight `#073B4C` | Sea Mist `#CDD8DB` (11.2:1 on the page, 14.4:1 on black) |
| Secondary ink | Slate `#5A7680` (4.8:1 on white) | `#8BA3AB` (5.4:1 on the raised surface, 7.9:1 on black) |

The bright brand colors don't work as text on light backgrounds, and the brand asks for them lightened on dark ones. For text and icons in those hues, use the shade for the mode:

| Base | Light mode: darker shade | Dark mode: lighter shade |
|---|---|---|
| Sea Green | `#047A5C` | `#5BE6C0` |
| Marigold | `#8F5F00` | `#FFD37A` |
| Coral | `#B5482A` | `#FAAB92` |
| Cerulean | `#0E7699` | `#5CC0E0` |
| Raspberry | `#B8183F` | `#F67C98` |

Chips (status, stage, Late) use a tint of their color as the background with the mode's text shade on it: a light tint in light mode, and in dark mode a dark tint, the color at 16% over black (for example `#01221A` for Sea Green, `#260B12` for Raspberry), each at least 7:1 with its shade. Solid fills with white text, such as the Delete button, are 14px semibold or larger in both modes (decision 9). The open section's Midnight pill with white text and a Sea Green icon is the same in both modes. The focus outline is Cerulean in light mode and the lighter Cerulean shade in dark mode.

**Stage colors**, used on chips, board columns and charts, so a stage looks the same everywhere:

| Stage | Color |
|---|---|
| New | Light mode: Sea Mist, darkened to `#A9BCC2` as in the mockup, as plain Sea Mist `#CDD8DB` is too faint on white and on its tint. Dark mode: plain Sea Mist |
| Qualified | Cerulean |
| Proposal | Marigold |
| Negotiation | Coral |
| Won | Sea Green |
| Lost | Slate, muted; in dark mode `#6B8790`, as Slate is too dim on black, with `#9AAFB6` as its text shade |

A board column's tint and a stage chip's background are the stage's tint for the mode, as for chips above.

Raspberry is kept for late deals, overdue follow-ups and deleting, so it always means "needs attention".

**Contact status colors**: Lead Marigold, Qualified Cerulean, Customer Sea Green.

**Charts**: revenue won is a Sea Green line; the last part of the line, the month in progress, is dashed; deals won are Cerulean bars with rounded tops; the pipeline and funnel use the stage colors. Gridlines are faint, axes carry plain labels, and every series is named. In dark mode the lines, bars and stage colors stay the same; gridlines use the divider color, axis labels the secondary ink, the hover band the grey-box color, the line's dots are filled with the panel color, and tooltips sit on the raised surface with the mode's ink.

### Layout of each screen

- **Top bar**: a panel (white, or black in dark mode) floating 16px from the edges of the window, 64px high. The Accountable logo and name on the left, then the five sections as pill-shaped links with an icon and a label. The open section is a Midnight pill with white text and a Sea Green icon. The mode toggle (G9) and "Add deal" sit on the right, the toggle first.
- **Page header**: the page title, with a short accent in Instrument Serif italic beside it (the date on the dashboard, "25 open deals" on the pipeline). The page's main action on the right ("Add contact"), with the search box and filters on a row beneath it.
- **Dashboard**: first, a full-width revenue panel: on the left, "Revenue won, last 12 months" as a large figure with its number of deals, and the open pipeline, expected revenue and win rate in small grey boxes beneath it; on the right, the line chart. Then follow-ups on the left (5 of 12 columns, as tall as the two panels beside it), with deals won and the open pipeline bar stacked on the right. Then the sales funnel and recent activity side by side. The follow-ups panel sits high on the page, as it's what the salesperson acts on.
- **Record pages**: a header panel with the name, its chips and Edit and Delete; a left column with details and linked records; a right column, wider, with "Log activity" and the timeline.
- **Pipeline**: the board's figures (open value, expected revenue, open deals and late deals, the last in a Raspberry tint) as small white boxes on the right of the header, then six columns of equal width. Each column is a rounded panel with a light tint of its stage color, with its stage marker, name, count, total and expected revenue at the top and an "Add deal" button. Open cards show a thin probability bar in the stage color. A dragged card lifts with a stronger shadow, and the place it will land is shown as a gap.

### States

- Loading: grey placeholder shapes in the layout of the content, not a spinner in the middle of the page.
- Empty: a short plain sentence and, where it makes sense, the button to add the first record.
- Errors: a message in the panel that failed ("Couldn't load deals. Try again.") with a retry button. Form errors show under their field.
- The grey boxes use the well color: `#F0F4F5` in light mode, `#0B222A` in dark mode. Loading placeholders use the ghost color: `#E6EDEF` in light mode, `#12313B` in dark mode.
- Focus is visible on every control, and every action can be done with the keyboard except dragging on the board, where editing the deal's stage in its form does the same job.

### Tone

Plain business English, short labels, no jargon and no exclamation marks. Buttons say what they do ("Save deal", "Delete organization"). Messages say what happened ("Deal moved to Won"). Money always has its currency.

## Tests

- **pytest** (backend): the business rules R1 to R12, the delete rules D1 to D3 and their preview counts, the dashboard figures against a small known data set, the board's ordering, the checks on each endpoint, and that the sample data meets the counts and spreads above.
- **Vitest** (frontend): money and date formatting, the late and due-state labels, the pipeline's totals as cards move, the table search, sort and pages, the form checks, and reading, switching and saving the mode, including storage that's missing, unavailable or holds an unexpected value.
- **Playwright Test** (`e2e/`, in the installed Google Chrome): starts its own backend (port 8100, `e2e/.data/e2e.db`, today fixed to 2026-06-15) and frontend (port 5174), so it never touches `data/`, and resets the data before each test. It covers adding, searching, sorting, paging, editing and deleting in each table; the status filter; dragging a deal between and within columns and the result after a refresh; Won making the contact a customer; logging and completing follow-ups; the dashboard reflecting changes; changes surviving a backend restart; the mode toggle switching to dark and back, the choice kept after a reload and across sections, and light mode on a fresh browser; and no console errors or warnings on any page, in either mode, which fail the test.

## Definition of done

A change is done when the product meets every requirement in this spec, with the spec updated for the change, `npm run check` passes, light mode still matches the chosen mockup and dark mode follows the dark colors above, and someone has used it end to end in Google Chrome the way a salesperson would: every section and action the change touches, each screen checked by eye in both modes, with no errors in the browser's console. Passing tests is necessary, but it isn't enough.
