# Plan: building the Accountable MVP

This plan builds what `docs/spec.md` describes, to meet the intent in `docs/changes/mvp/intent.md`. It follows the spec's requirement IDs (G, T, O, C, DL, P, A, DB, D) and business rule IDs (R1 to R12), and the chosen mockup, `docs/mockups/mockup-b.html`. The repo has no app code yet, so almost every file below is new. "Traceability" at the end of Proof maps every one of the spec's 74 IDs to the phase that builds it and the test that proves it.

## Files that change

### How the code is organized

Accountable starts as a CRM and will grow into a Business OS with ERP. The code is grouped by business area, so a later area (such as `erp`) sits beside `crm` without touching it:

- **Backend:** a small shared `core/` (settings, today's date, the database connection) and one package per business area. The MVP has one area, `crm/`. Inside it, each kind of record has one module holding its routes, its queries and its delete rules, and the rules shared across records sit in `rules.py`.
- **Frontend:** shared UI in `components/` and `lib/`, and one folder per feature in `features/`, mirroring the backend. Each feature folder holds its pages, its form and its data hooks.
- **No extra layers.** No service or repository classes, no base classes, no dependency injection beyond FastAPI's own. A module is split only when it grows past what one person can read comfortably.
- **One source for the API's shape.** The backend's Pydantic models define the API; the frontend's TypeScript types are generated from FastAPI's OpenAPI document, never copied by hand.

### Root

| File | Change |
|---|---|
| `package.json` | New. npm workspace with `frontend/`, and the scripts: `dev`, `predev`, `dev:api`, `dev:web`, `test`, `test:api`, `test:web`, `test:e2e`, `seed` and `api:types`. Dev dependencies: `concurrently` and `@playwright/test`. |
| `package-lock.json` | New, written by npm. |
| `pyproject.toml` | New. Project `accountable`, Python 3.12, package `backend`. Dependencies: `fastapi`, `uvicorn[standard]`, `sqlalchemy`, `pydantic`. Dev dependencies: `pytest`, `httpx`. Added with `uv add`. |
| `uv.lock` | New, written by uv. |
| `playwright.config.ts` | New. Tests in `e2e/`, the installed Google Chrome (`channel: "chrome"`), one worker, and a `webServer` entry for each of the backend (port 8100, its own database, test mode on, today fixed) and the frontend (port 5174, sending `/api` to 8100). |
| `.gitignore` | Add `data/` and `e2e/.data/`. `*.db` is already ignored. |
| `docs/spec.md` | Small corrections, made in phase 0 so the spec stays the truth: (1) Commands: `npm run dev` installs what's missing by itself, so it's the one command (Risks, item 3). (2) Frontend: the funnel and the open pipeline bar are plain styled elements, as in the mockup, and Recharts draws the line and bar charts. (3) Architecture: the backend and frontend layout described in "How the code is organized", and types generated from OpenAPI. |
| `docs/STATUS.md` | Updated at the end of each phase; at the end it says how to run, test and reset the app. |
| `README.md` | Not changed; it's the course's guide. |

### Backend (`backend/`)

| File | What it holds |
|---|---|
| `__init__.py` | Empty; makes `backend` a package. |
| `main.py` | The FastAPI app: mounts each area's routers under `/api`, turns errors into `{"detail": ...}` with a 4xx status, and on start creates the database and loads the sample data if it's new or empty. |
| `openapi.py` | Writes the app's OpenAPI document to `frontend/src/api/openapi.json`. Run by `npm run api:types` as `uv run python -m backend.openapi`. |
| `testing.py` | `POST /api/test/reset`, which reloads the sample data. Only mounted when `ACCOUNTABLE_TEST=1`, for the end-to-end tests. |
| `core/__init__.py` | Empty. |
| `core/config.py` | Settings read from the environment: `ACCOUNTABLE_DB` (default `data/accountable.db`), `ACCOUNTABLE_TODAY` (fixes "today" for tests, as `YYYY-MM-DD`), `ACCOUNTABLE_TEST` (turns on the reset endpoint). `today()` is the only place the app reads the date. |
| `core/db.py` | The one shared SQLAlchemy `MetaData` that every area's tables join, the engine, `PRAGMA foreign_keys=ON` on every connection, a connection-per-request dependency that commits or rolls back, and `create_all` / `drop_all`. Keeping one metadata lets Alembic generate the first migration from it when migrations arrive (Risks, item 12). |
| `crm/__init__.py` | Exposes the CRM routers as one list for `main.py` to mount. |
| `crm/tables.py` | The four tables with their columns, checks (including R9: an activity on exactly one of a contact or a deal), foreign keys and indexes, as in the spec's data model. |
| `crm/schemas.py` | Pydantic models for every CRM request and response: create and update models for each record, list rows with their counts and flags (`is_late`, `is_overdue`, `expected_revenue`), timeline entries, delete previews, the move request and the dashboard response. Field checks: names required, email format if given, value 0 or more, probability 0 to 100, stage and status from their lists. |
| `crm/rules.py` | Plain functions shared by several records: the stage list and usual probabilities, `is_open`, `is_late` (R6), `is_overdue` and `is_due_soon` (R12), `expected_revenue` (R5), `apply_stage_change` (R1 to R4: probability, close date on Won or Lost, contact to customer, system entries, A5), and the board order: put a deal at an index in a stage and renumber that column from 0 (R7), and put a new deal at the top of its stage (R8). |
| `crm/organizations.py` | Routes and queries for organizations: list with counts (O1), add, get with contacts and deals (O3), edit, timeline (O4, R11), delete preview and delete (D1). |
| `crm/contacts.py` | Routes and queries for contacts: list with status filter (C1, C2), add, get with organization and deals (C4), edit, timeline (C5, R10), log activity (C6), delete preview and delete (D2). |
| `crm/deals.py` | Routes and queries for deals: list with flags (DL1, DL4), add at the top of its stage (R8), get, edit (a stage change goes through `apply_stage_change` and the board order), move (P3, R7), timeline, log activity (DL6), delete preview and delete (D3). |
| `crm/activities.py` | Edit and delete an activity (A2), mark a follow-up done (A4), system entries refused (A5); and the shared timeline query that the three timelines use, newest first, each entry with the record it was logged on (A3). |
| `crm/dashboard.py` | Works out every dashboard figure from the database and serves `GET /api/dashboard`: the four figures (DB1), the 12 months of revenue and deals won (DB2, DB3), open value and count by stage (DB4), the funnel (DB5, decision 1), follow-ups (DB6), the 10 newest entries (DB7), and `today`. |
| `crm/seed_data.py` | The fixed lists the sample data draws from: organization names, industries, people's names, job titles, deal names, activity descriptions. |
| `crm/seed.py` | Builds the sample data from a fixed random seed, with dates relative to `today()`, to the counts and spreads in the spec. Run as `uv run python -m backend.crm.seed` by `npm run seed`: drop every table, create them, load. |
| `tests/conftest.py` | Fixtures: a fresh database file per test in a temporary folder, a fixed today, a `TestClient`, and small builders for organizations, contacts, deals and activities. |
| `tests/test_openapi.py`, `tests/test_testing.py`, `tests/crm/test_*.py` | The pytest files listed under Proof. |

### Frontend (`frontend/`)

| File | What it holds |
|---|---|
| `package.json` | Dependencies: `react`, `react-dom`, `react-router`, `@tanstack/react-query`, `@tanstack/react-table`, `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `recharts`, Radix primitives (`dialog`, `alert-dialog`, `dropdown-menu`, `select`, `tooltip`, `popover`, `checkbox`), `cmdk` (the searchable organization and contact pickers), `react-hook-form`, `zod`, `@hookform/resolvers`, `date-fns`, `lucide-react`, `sonner`, `tailwindcss` with `@tailwindcss/vite`, and the three `@fontsource` fonts. Dev: `vite`, `@vitejs/plugin-react`, `typescript`, `openapi-typescript`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`. |
| `index.html`, `vite.config.ts`, `tsconfig.json`, `tsconfig.node.json` | The Vite app. `vite.config.ts` sends `/api` to the backend at `ACCOUNTABLE_API_PORT` (default 8000) and sets up Vitest with jsdom. |
| `src/main.tsx`, `src/App.tsx` | Start-up, the query client, the router with the spec's routes, the top bar layout, the toaster, and "Page not found". |
| `src/styles.css` | Tailwind, the bundled font imports (G3), and the brand as theme tokens: colors and their darker text shades, stage and status colors and tints, the page background, radii (16, 12, 8), the panel shadow, and the type scale. |
| `src/api/openapi.json`, `src/api/schema.d.ts` | The backend's OpenAPI document and the TypeScript types generated from it by `npm run api:types`. Both committed; never edited by hand. |
| `src/api/client.ts` | A small `fetch` wrapper for `/api`, typed with `schema.d.ts`, that turns `{"detail": ...}` errors into thrown errors with the message. |
| `src/lib/format.ts` | Money with its currency (`$48,500`, short `$1.2M`, G4), dates and date and time (G5), and the due labels ("3 days overdue", "Due today", "Due tomorrow", "Due Thu, Mar 12"), all taking `today` as an argument. |
| `src/lib/stages.ts` | Stage and status lists, labels, colors and usual probabilities, in one place for the chips, the board and the charts. |
| `src/components/TopBar.tsx` | The floating top bar: logo, the five pill links with the open one in Midnight, and "Add deal" (G1, G8). |
| `src/components/Panel.tsx`, `PageHeader.tsx` | The white rounded panel and the page header with its serif accent. |
| `src/components/Chip.tsx` | One chip with variants for stage, status and late, in the brand's tints. |
| `src/components/DataTable.tsx` | One table for all three sections on TanStack Table: search across text columns (T1), three-step sorting with an arrow (T2), an "Add" button that opens the section's form in a dialog (T3), Edit and Delete on each row (T4), click to open (T6), every record name a link (G7), the "No ... match" line (T7), 25 rows a page with "26 to 50 of 60", Previous and Next (T8), the heading row fixed in place (T9), and jumping to the page of a newly added row. |
| `src/components/ConfirmDelete.tsx` | The confirmation dialog: loads the preview, builds the sentence from its counts with zero counts left out and "their" for people (D4), and deletes only on confirm (T5). |
| `src/components/RecordPicker.tsx` | Searchable picker for an organization or a contact, with an empty choice where the field is optional. |
| `src/components/Timeline.tsx` | Timeline entries newest first with type icon, description, date and time, "on Acme renewal" when logged elsewhere, links to each record (G7), follow-up date with checkbox, overdue in Raspberry, done struck through, edit and delete for user entries, read-only system entries (A3 to A5). |
| `src/components/States.tsx` | Loading placeholders, empty states, and the error panel with "Try again". |
| `src/features/organizations/` | `api.ts` (its query hooks and which query keys each change refreshes), `OrganizationsPage.tsx`, `OrganizationPage.tsx`, `OrganizationForm.tsx`. O1 to O4. |
| `src/features/contacts/` | `api.ts`, `ContactsPage.tsx` with the status filter and its counts, `ContactPage.tsx`, `ContactForm.tsx`. C1 to C6. |
| `src/features/deals/` | `api.ts`, `DealsPage.tsx`, `DealPage.tsx`, `DealForm.tsx` (fills the stage's probability, DL3, and can start at a given stage, P7). DL1 to DL7. |
| `src/features/activities/` | `api.ts` and `ActivityForm.tsx`: log, edit and delete activities with their type, description, time and follow-up (A1, A2). |
| `src/features/pipeline/` | `PipelinePage.tsx`, `Column.tsx`, `DealCard.tsx` on dnd-kit, and `board.ts`: pure functions to group deals into columns by position, move a deal to a stage and index (the same result as the backend's), and work out the board's and each column's totals and expected revenue (P5, P6). P1 to P9. |
| `src/features/dashboard/` | `api.ts`, `DashboardPage.tsx`, `RevenuePanel.tsx`, `DealsWonChart.tsx`, `PipelineBar.tsx`, `Funnel.tsx`, `FollowUps.tsx`, `RecentActivity.tsx`. DB1 to DB9, laid out as in the mockup. |
| `src/test/setup.ts`, `src/**/*.test.ts(x)` | Vitest setup and the test files listed under Proof, each beside the file it tests. |

Data refreshing works by query-key prefixes: every query key starts with its feature's name (`["deals", ...]`, `["dashboard"]`), and each change in a feature's `api.ts` refreshes the prefixes it affects. Moving a deal, for example, refreshes `deals`, `contacts`, `organizations`, `activities` and `dashboard`, so every screen stays current (DB8).

### End-to-end (`e2e/`)

| File | What it holds |
|---|---|
| `fixtures.ts` | A Playwright fixture that resets the data through `/api/test/reset` before each test and fails the test if the browser console logs an error or warning (G6). |
| `*.spec.ts` | The end-to-end files listed under Proof. |
| `mockup.spec.ts` | Takes screenshots of the dashboard and the pipeline at 1440px wide into `test-results/`, to compare with `docs/mockups/mockup-b.png`. |

## Order of work

Each phase ends with its tests passing, `docs/STATUS.md` updated and a commit. A later phase never starts on a red test suite. The IDs after each step are the spec's requirements and rules that step builds.

### Phase 0: Skeleton and commands

1. Make the small corrections to `docs/spec.md` listed above.
2. `pyproject.toml` through `uv init` and `uv add`; `backend/main.py` with `GET /api/health`; `core/config.py` and `core/db.py`.
3. Root `package.json` with the workspace and every script; `frontend/` from the Vite React TypeScript template, with Tailwind, the bundled fonts and the brand tokens in `styles.css` (G3), and a placeholder page that calls `/api/health`.
4. `backend/openapi.py`, `npm run api:types`, and the first generated `openapi.json` and `schema.d.ts`.
5. `playwright.config.ts` with the console-error fixture (G6) and one smoke test that opens the app in Chrome; one placeholder pytest and one Vitest test.
6. Check: `npm run dev` on a fresh clone installs what's missing, starts both servers and prints the address; `npm test` runs all three test runners and passes.

### Phase 1: Data, rules and sample data

1. `crm/tables.py`: the four tables, checks (R9) and indexes, on the shared metadata, with foreign keys turned on so data is kept as the spec says (G2).
2. `crm/rules.py`, test-first, since everything else depends on it: stage rules (R1 to R4, A5), expected revenue (R5), late (R6, DL4), overdue and due soon (R12), board order (R7, R8).
3. `crm/seed_data.py` and `crm/seed.py`: deterministic sample data to the spec's counts, relative to today, with stage-change entries matching each deal and every won deal's main contact a customer. Loading on start when the database is new or empty; `npm run seed` for a reset.
4. Check: pytest for rules and sample data passes; `npm run seed` creates `data/accountable.db` with the right counts.

### Phase 2: The API

1. `crm/schemas.py` (A1's fields and every other record's checks).
2. `crm/organizations.py`, `crm/contacts.py`, `crm/deals.py`: list, add, get, edit, with the counts and flags on list rows (O1, C1, C2, DL1, DL4). Changing a deal's stage through edit goes through `apply_stage_change` and the board order.
3. Move in `crm/deals.py` (P3, R7).
4. `crm/activities.py`: log on a contact or a deal, edit, delete, mark done; system entries refused (A1, A2, A4, A5).
5. The three timelines (O4, C5, R10, R11, A3).
6. Delete previews and deletes in each record's module (D1, D2, D3, T5).
7. `crm/dashboard.py` (DB1 to DB7).
8. `testing.py` behind `ACCOUNTABLE_TEST`.
9. `npm run api:types` to regenerate the frontend's types.
10. Check: the full pytest suite passes, including the dashboard figures against a small hand-made data set and the OpenAPI check.

### Phase 3: Frontend foundations

1. `api/client.ts` on the generated types.
2. `lib/format.ts` (G4, G5) and `lib/stages.ts`, test-first.
3. App layout: `TopBar` (G1, G8), `PageHeader`, `Panel`, `Chip`, `States`, routes with empty pages, "Page not found".
4. `DataTable` (T1 to T9, G7), `ConfirmDelete` (T5, D4), `RecordPicker`, `Timeline` (A3 to A5).
5. The four forms in their feature folders: `OrganizationForm` (O2), `ContactForm` (C3), `DealForm` (DL2, DL3, P7), `ActivityForm` (A1).
6. Check: Vitest passes; every route opens in Chrome with the top bar and no console errors.

### Phase 4: Organizations, contacts, deals and timelines

1. The three table pages with add, edit and delete (T3, T4, O1, C1, DL1), the contacts status filter (C2), and the late chip on deals (DL4).
2. The three record pages with their linked records (O3, C4, DL5, DL7), every name a link (G7), "Log activity" on contacts and deals (C6, DL6, A2), and timelines with follow-ups that can be marked done (O4, C5, A4).
3. After deleting from a record's own page, go to its table (D5); a record that no longer exists shows "Page not found".
4. Check: Vitest passes; the end-to-end tests for tables, record pages, activities and deletes pass, and changes survive a refresh (G2).

### Phase 5: Pipeline

1. `features/pipeline/board.ts`, test-first (P5, P6).
2. The board on dnd-kit: six columns in saved order (P1), cards with their details and late chip (P2), sortable within and across columns, drop anywhere (P3), keyboard sensor as well as the pointer.
3. On drop: update the cached deals at once (P4) so the card and every total move immediately (P5), send the move, and on failure put the cache back and show a message.
4. Column "Add deal" with the stage set (P7); card click opens the deal (P8, G7); the column scrolls on its own and the board fits 1440px (P9).
5. Check: Vitest passes; the pipeline end-to-end tests pass, including after a refresh.

### Phase 6: Dashboard

1. The revenue panel: large figure and three small figures (DB1), Recharts line chart with the month in progress dashed (DB2) and styled tooltips (DB9).
2. Deals won bar chart (DB3), open pipeline bar (DB4), funnel (DB5), follow-ups with checkboxes (DB6), recent activity with links (DB7, G7).
3. Check: the dashboard end-to-end tests pass, including a deal moved to Won and a new follow-up showing up (DB8).

### Phase 7: Proof, polish and handover

1. Run `npm test` in full.
2. Run `mockup.spec.ts` and compare the screenshots with `docs/mockups/mockup-b.png` by eye; fix differences in layout, spacing, color and type that the spec doesn't override.
3. Walk through every section and action in Chrome as a salesperson would (success criterion 8), with the console open. Check by eye what no test checks: the fixed heading row (T9), chart tooltips (DB9), and the app working with the network turned off (G3).
4. Restart the app and check that changes are still there (G2); run `npm run seed` and check the sample data is back.
5. Update `docs/STATUS.md` with how to run, test and reset the app, and what's done.

## Risks

1. **Drag and drop is the riskiest part.** Sorting across six columns, dropping anywhere, updating at once and putting things back on failure all have to agree with the server's order. Mitigation: the order logic is one pure function on each side (`crm/rules.py`, `features/pipeline/board.ts`), tested with the same cases; the server's answer replaces the cached order after every move; dnd-kit's keyboard sensor gives a second way to move cards; the end-to-end tests drag with real mouse steps (dnd-kit needs intermediate mouse moves to start a drag) and check the order after a refresh.
2. **"Today" and time zones.** Late deals, overdue follow-ups, the 12-month window and the sample data all depend on the date, so tests could fail near midnight or at month ends. Mitigation: `core/config.today()` is the only source, the tests fix it through `ACCOUNTABLE_TODAY`, dates are stored as plain `YYYY-MM-DD`, and the frontend uses the `today` the backend sends instead of its own clock.
3. **One command on Mac, Linux and Windows.** A non-technical person should only need `npm run dev` (success criterion 1). Mitigation: a `predev` script runs `npm install` (quick when nothing is missing), `uv run` installs the Python side by itself, `concurrently` runs both servers on every system, scripts never set environment variables in shell syntax (Playwright's config sets them), and the backend creates `data/` itself. Node 24 or later and uv must already be installed; `docs/STATUS.md` says so.
4. **SQLite ignores foreign keys unless asked.** Without `PRAGMA foreign_keys=ON` the delete rules would silently not cascade. Mitigation: the pragma is set on every connection, the deletes are also done explicitly in one transaction, and pytest checks D1 to D3 row by row.
5. **Tests touching real data.** Mitigation: pytest uses a temporary database per test; the end-to-end backend uses `e2e/.data/e2e.db` on port 8100; the reset endpoint only exists in test mode; a pytest checks the endpoint is absent without `ACCOUNTABLE_TEST`.
6. **Stale screens.** A change on one page has to show on others (counts, timelines, the dashboard). Mitigation: query keys start with their feature's name, each change refreshes the prefixes it affects, and the end-to-end tests check across pages (a deal moved to Won appears on the dashboard and the contact shows as a customer).
7. **Frontend types drifting from the API.** Mitigation: types are generated from the backend's OpenAPI document, and `tests/test_openapi.py` fails if the committed `openapi.json` no longer matches the app, so a forgotten `npm run api:types` fails `npm test`.
8. **Dashboard figures quietly wrong.** Month bucketing, the funnel's definition and win rate are easy to get slightly wrong. Mitigation: a pytest with a small hand-made data set checks every figure against numbers worked out by hand.
9. **Console errors from libraries.** Recharts and React warn easily (sizes of zero, missing keys), and G6 allows none. Mitigation: the end-to-end fixture fails any test with a console error or warning, so they're caught in the phase that adds them.
10. **Drifting from the mockup, or copying too much of it.** Mitigation: the brand tokens live in one CSS file, the fonts are bundled, phase 7 compares screenshots, and the spec's list of where it overrides the mockup is followed (no global search, 10 recent entries, bundled fonts, styled tooltips).
11. **Ports already in use, or Chrome missing.** Port 8000 or 5173 may be taken. Mitigation: Vite moves to the next free port and prints it; if 8000 is taken, the backend's error says so, and `docs/STATUS.md` explains what to do. The tests use 8100 and 5174 so they can run while the app is open. Playwright uses the installed Google Chrome; if it's missing, the run stops with Playwright's own message, and `docs/STATUS.md` names Chrome as a requirement.
12. **The next schema change.** The MVP creates its tables from their definitions and resets with `npm run seed`, so a later change to a table can't keep existing data. Mitigation: every table joins one shared metadata in `core/db.py`, so Alembic can generate a first migration from it when the move to Supabase arrives; until then, a schema change means a reset, which `docs/STATUS.md` says.
13. **Decided against:**
    - Grouping code by kind (all routers together, all schemas together): it puts CRM and future ERP code side by side with no boundary. Grouping by business area keeps each area in one place.
    - Service, repository or base classes: at this size they add files without removing any code. Each record's module holds its routes and queries until it grows.
    - Migrations in the MVP: the data is local and resettable; Alembic comes with Supabase (item 12).
    - A separate events table for system entries: they're activities of type `system`, which keeps timelines one query.
    - Fractional positions on the board: renumbering a column of about 10 cards is simpler and always tidy.
    - Server-side search, sorting and paging: 60 rows load at once.
    - A global state library: TanStack Query's cache is enough.
    - Recharts for the funnel and pipeline bar: plain elements match the mockup and are easier to style.
    - Hand-written TypeScript types for the API: they drift; generated types don't.

## Proof

`npm test` runs all of these and fails if any fails. Success criterion 8 also needs the walk-through by hand in phase 7.

### Unit tests: backend (pytest, `backend/tests/`)

| File | Checks |
|---|---|
| `crm/test_rules.py` | Usual probability per stage; R1: stage change without a probability takes the usual one, with a probability keeps it, a hand-set probability survives an edit without a stage change; R2: Won or Lost sets the close date to today unless one is given, and moving back out keeps it (decision 3); R3: Won makes the main contact a customer and adds "Became a customer" once, not again if already a customer, nothing without a main contact; R4: "Moved from X to Y" entry on every stage change, none when the stage stays; R5 rounding; R6 late only for open deals before today; R12 overdue and due soon at the edges (yesterday, today, day 7, day 8, done); R7: move within a column up and down, to the top, to the end, to another column, into an empty column, index past the end, columns renumbered from 0 with no gaps; R8: new deal and stage change from the form go to position 0. |
| `crm/test_organizations.py`, `crm/test_contacts.py`, `crm/test_deals.py` | Add, get, list, edit for each; required fields and their errors (organization name, contact name, deal name, deal organization, value 0 or more, probability 0 to 100, email format); a contact saves without an organization and a deal can't; list counts and flags (contact count, open deals, open pipeline, `is_late`, `expected_revenue`); contacts filtered by status; 404 for a missing record. |
| `crm/test_move.py` | The move endpoint end to end: stage, probability, close date, contact status, system entries and positions all updated together; an invalid stage refused with nothing changed. |
| `crm/test_activities.py` | Log on a contact and on a deal; R9: exactly one of the two required, at the API and at the database check; edit and delete; mark a follow-up done; system entries can't be edited or deleted. |
| `crm/test_timelines.py` | Newest first; a deal's activities show on its main contact (R10) and move with a change of main contact (decision 2); a contact's own activities don't show on their deals; an organization's timeline has its contacts' and its deals' activities once each, and not a deal of another organization whose main contact works here (R11). |
| `crm/test_deletes.py` | D1: organization deletes its deals and their activities, keeps its contacts unlinked, and the preview counts match; D2: contact deletes their activities, deals stay with no main contact and keep their activities; D3: deal deletes its activities; the preview counts match what's deleted. |
| `crm/test_dashboard.py` | Against a hand-made data set with a fixed today: the four figures, revenue and deals won for each of the 12 months (a deal closed on the 1st and the last day of a month, one 13 months ago left out), open value by stage, the funnel with lost deals left out, follow-ups (overdue first, oldest first, done and later ones left out), the 10 newest entries, and `today`. |
| `crm/test_seed.py` | About 20 / 60 / 50 / 150 records; every status and stage present; every one of the 12 months has a won deal; at least 4 late deals; overdue and due-soon follow-ups present; every won deal's main contact a customer; the same data twice for the same day; loads on start into an empty database and not into one that has data; data written through one app instance is read back by a new one on the same file (G2). |
| `test_testing.py` | The reset endpoint exists only when `ACCOUNTABLE_TEST=1`, and it restores the sample data. |
| `test_openapi.py` | The committed `frontend/src/api/openapi.json` matches the app's current OpenAPI document. |

### Unit tests: frontend (Vitest, beside the files they test in `frontend/src/`)

| File | Checks |
|---|---|
| `lib/format.test.ts` | G4: money with the currency and thousands separators, short money (`$1.2M`, `$348K`); G5: dates, date and time; every due label at its edges. |
| `lib/stages.test.ts` | Stage order, open stages, usual probabilities and colors. |
| `features/pipeline/board.test.ts` | Grouping by position; moves within and across columns give the same order as the backend cases; board totals and expected revenue leave out Won and Lost (P5, P6); column totals. |
| `components/ConfirmDelete.test.tsx` | The D1 to D3 sentences from a preview, with zero counts left out, singular and plural right, and "their" for people (D4); nothing deleted until confirmed (T5). |
| `components/DataTable.test.tsx` | T1: search across columns, case ignored; T2: sort ascending, descending and cleared; T3: "Add" opens the form; T7: the no-match line; T8: 25 rows a page, the "26 to 50 of 60" line, Previous and Next disabled at the ends, back to page 1 when the search changes; G7: names are links. |
| `components/Timeline.test.tsx` | A3: newest first, "on ..." shown for entries from another record; A4: overdue in Raspberry, done struck through; A5: no edit or delete on system entries. |
| `features/deals/DealForm.test.tsx` | DL2: required fields show their errors, organization required, main contact optional; DL3: choosing a stage fills its probability, which can then be changed; P7: starts at a given stage. |
| `features/contacts/ContactForm.test.tsx` | C3: name required, email checked only if given, organization optional, status defaults to Lead. |
| `features/activities/ActivityForm.test.tsx` | A1: type and description required, time defaults to now, follow-up optional. |
| `features/dashboard/FollowUps.test.tsx` | DB6: order and labels from a given `today`; ticking calls the change and removes the row. |

### End-to-end tests (Playwright Test in Google Chrome, `e2e/`)

Every test starts from freshly reset sample data and fails on any console error or warning (G6).

| File | Checks | Success criteria |
|---|---|---|
| `smoke.spec.ts` | The app opens on the dashboard with sample data (G1); each of the five sections opens from the top bar with its link marked; "Add deal" in the top bar opens the deal form (G8); an unknown address shows "Page not found". | 1 |
| `organizations.spec.ts` | Add an organization (T3), find it by search, sort by a column, page through, edit it, delete it after the confirmation; all still there or gone after a refresh. Its page shows contacts, deals and the combined timeline (O3, O4), and names link to their records (G7). | 2, 3, 5 |
| `contacts.spec.ts` | Add a lead with no organization (C3); filter by each status with counts (C2); search, sort, page, edit, delete; the contact page shows their organization, deals and timeline (C4, C5). | 2, 3 |
| `deals.spec.ts` | Add a deal; saving without an organization is refused with a message (DL2); the stage fills the probability (DL3); late deals show the chip (DL4) and the deal page shows days late (DL5); the close date label reads "Expected close" or "Closed" (DL7); search, sort, page, edit, delete. | 2, 3, 4 |
| `deletes.spec.ts` | Deleting an organization shows the counts (T5, D1), then its deals are gone and its contacts remain with no organization; deleting a contact leaves its deals with no main contact (D2); deleting a deal from its own page goes back to the deals table (D3, D5), and its old address shows "Page not found". | 2, 3 |
| `activities.spec.ts` | Log a call with a follow-up on a deal (DL6, A1); it shows on the deal and on its main contact, newest first (A3, C5); log a note on a contact (C6); the follow-up shows on the dashboard; mark it done from the timeline (A4) and it leaves the dashboard; edit and delete an activity (A2); a stage-change entry has no edit or delete (A5). | 5, 6 |
| `pipeline.spec.ts` | Six columns in order with their cards (P1, P2); drag a card to another column: stage and probability change on the card and in the deals table, a "Moved from" entry appears; the board and column totals change at once (P4, P5) and leave out Won and Lost (P6); drag within a column and across, refresh, and the order holds (P3); drag to Won: close date today, main contact a customer with a timeline entry; add a deal in a column and it starts at that stage at the top (P7); late cards show the chip; clicking a card opens the deal (P8); at 1440px the board shows all six columns without scrolling sideways (P9). | 4, 5 |
| `dashboard.spec.ts` | The figures match the sample data from the API (DB1); the line chart, bar chart, open pipeline bar and funnel are drawn with 12 months and the stages (DB2 to DB5); recent activity shows 10 entries that link to their records (DB7); moving a deal to Won raises revenue won and the count, and a new follow-up due tomorrow appears (DB8); marking it done on the dashboard removes it (DB6). | 5, 6, 7 |
| `persistence.spec.ts` | Changes survive a refresh; the backend restarted on the same test database still shows them (G2); the reset brings back the sample data. | 2 |
| `mockup.spec.ts` | Screenshots of the dashboard and pipeline at 1440px for the comparison with the mockup. It doesn't fail on differences; phase 7 checks them by eye. | 7 |

### Checks by hand (phase 7)

- On a fresh clone: `npm run dev`, open the printed address in Chrome, land on the dashboard with sample data (criterion 1).
- Every section and action in the intent, used as a salesperson would, each screen checked by eye against the brand and the mockup, with the console open and empty (criteria 7 and 8).
- What no automated test checks: the heading row stays in place while scrolling (T9), chart tooltips show the month and exact figure (DB9), and the app works with the network turned off (G3).
- Stop and start the app: every change is still there. `npm run seed`: the sample data is back (criterion 2).

### Traceability

Every requirement and rule in `docs/spec.md`, the phase that builds it, and what proves it. "By hand" means the phase 7 checks.

| ID | What it is | Phase | Proven by |
|---|---|---|---|
| G1 | Opens on the Dashboard, the top bar shows the open section | 3 | smoke.spec |
| G2 | Every change saved, survives refresh and restart | 1, 4 | test_seed, persistence.spec |
| G3 | Works offline, fonts and libraries bundled | 0 | By hand |
| G4 | Money in US dollars with its currency | 3 | format.test |
| G5 | Date and time formats | 3 | format.test |
| G6 | No console errors or warnings | 0, every phase | The e2e fixture, on every test |
| G7 | Every record name links to its page | 3, 4, 5, 6 | DataTable.test, organizations.spec, dashboard.spec |
| G8 | "Add deal" in the top bar | 3 | smoke.spec |
| T1 | Search as you type | 3 | DataTable.test, table specs |
| T2 | Three-step column sort | 3 | DataTable.test, table specs |
| T3 | "Add" opens the form in a dialog | 3, 4 | DataTable.test, organizations.spec |
| T4 | Edit and Delete on each row | 3, 4 | Table specs |
| T5 | Delete confirmation with counts | 2, 3 | ConfirmDelete.test, deletes.spec |
| T6 | Row click opens the record | 3 | Table specs |
| T7 | "No ... match" line | 3 | DataTable.test |
| T8 | 25 rows a page | 3 | DataTable.test, table specs |
| T9 | Heading row fixed in place | 3 | By hand |
| O1 | Organization table columns | 2, 4 | test_organizations, organizations.spec |
| O2 | Organization form fields | 3 | organizations.spec |
| O3 | Organization page sections | 4 | organizations.spec |
| O4 | Organization timeline | 2, 4 | test_timelines, organizations.spec |
| C1 | Contact table columns | 2, 4 | test_contacts, contacts.spec |
| C2 | Status filter with counts | 2, 4 | test_contacts, contacts.spec |
| C3 | Contact form fields | 3 | ContactForm.test, contacts.spec |
| C4 | Contact page sections | 4 | contacts.spec |
| C5 | Contact timeline | 2, 4 | test_timelines, contacts.spec, activities.spec |
| C6 | Log activity from a contact | 4 | activities.spec |
| DL1 | Deal table columns | 2, 4 | test_deals, deals.spec |
| DL2 | Deal form fields, organization required | 3 | DealForm.test, deals.spec |
| DL3 | Stage fills its probability | 3 | DealForm.test, deals.spec |
| DL4 | Late chip | 1, 4 | test_rules, deals.spec |
| DL5 | Deal page, days late | 4 | deals.spec |
| DL6 | Log activity from a deal | 4 | activities.spec |
| DL7 | "Expected close" or "Closed" | 4 | deals.spec |
| P1 | Six columns in saved order | 5 | pipeline.spec |
| P2 | Card contents and late chip | 5 | pipeline.spec |
| P3 | Drag between and within columns, order kept | 1, 2, 5 | test_rules, test_move, pipeline.spec |
| P4 | Card moves at once, back on failure | 5 | board.test, pipeline.spec |
| P5 | Board and column totals change at once | 5 | board.test, pipeline.spec |
| P6 | Won and Lost left out of totals | 5 | board.test, pipeline.spec |
| P7 | "Add deal" in a column sets the stage | 3, 5 | DealForm.test, pipeline.spec |
| P8 | Card click opens the deal | 5 | pipeline.spec |
| P9 | Fits 1440px, columns scroll | 5 | pipeline.spec |
| A1 | Activity fields | 2, 3 | test_activities, ActivityForm.test, activities.spec |
| A2 | Log, edit and delete activities | 2, 4 | test_activities, activities.spec |
| A3 | Timeline entries, newest first | 2, 3 | test_timelines, Timeline.test, activities.spec |
| A4 | Follow-up checkbox, overdue and done styles | 2, 3, 4 | Timeline.test, activities.spec |
| A5 | System entries, read-only | 1, 2, 3 | test_rules, test_activities, Timeline.test, activities.spec |
| DB1 | Four figures | 2, 6 | test_dashboard, dashboard.spec |
| DB2 | Revenue won line chart | 2, 6 | test_dashboard, dashboard.spec |
| DB3 | Deals won bar chart | 2, 6 | test_dashboard, dashboard.spec |
| DB4 | Open pipeline bar | 2, 6 | test_dashboard, dashboard.spec |
| DB5 | Sales funnel | 2, 6 | test_dashboard, dashboard.spec |
| DB6 | Follow-ups, marked done on the dashboard | 2, 6 | test_dashboard, FollowUps.test, dashboard.spec |
| DB7 | 10 newest timeline entries | 2, 6 | test_dashboard, dashboard.spec |
| DB8 | Figures reflect every change | 3, 6 | dashboard.spec |
| DB9 | Chart tooltips | 6 | By hand |
| D1 | Organization delete rules | 2 | test_deletes, deletes.spec |
| D2 | Contact delete rules | 2 | test_deletes, deletes.spec |
| D3 | Deal delete rules | 2 | test_deletes, deletes.spec |
| D4 | Zero counts left out, "their" | 3 | ConfirmDelete.test |
| D5 | Delete from a record page goes to its table | 4 | deletes.spec |
| R1 | Probability on stage change | 1 | test_rules |
| R2 | Close date on Won or Lost | 1 | test_rules |
| R3 | Won makes the main contact a customer | 1 | test_rules, pipeline.spec |
| R4 | "Moved from X to Y" entry | 1 | test_rules, pipeline.spec |
| R5 | Expected revenue | 1 | test_rules |
| R6 | Late deal | 1 | test_rules |
| R7 | Board order on move | 1 | test_rules, test_move |
| R8 | New deal at the top of its stage | 1 | test_rules, pipeline.spec |
| R9 | Activity on exactly one record | 1 | test_activities |
| R10 | Contact timeline | 2 | test_timelines |
| R11 | Organization timeline | 2 | test_timelines |
| R12 | Overdue and due soon | 1 | test_rules, FollowUps.test |
