# How it's built, run and tested

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md). Decision numbers are shared across the whole spec.

## Decisions

- **5. "Today" is the computer's local date.** Late deals, overdue follow-ups, the 12-month window and close dates set on Won or Lost all use it. A deployed version will need a time zone setting.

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

- **Colors live in one place**, `src/styles.css`, as tokens named for their role: `ink` and `ink-muted`; the surfaces `page`, `panel`, `raised`, `picker`, `field`, `well`, `ghost` and `ghost-hover`, `row-hover`, `divider`, `faint`, `icon-bg`, `input-line`, `checkbox-line`, `chart-cursor`, `overlay` and `focus`; each brand color's `-tint` and `-ink`; `stage-{id}`, `stage-{id}-tint` and `stage-{id}-ink` for the six stages; and the `shadow-*` shapes. The brand colors themselves (`sea-green`, `marigold`, `coral`, `cerulean`, `raspberry`, `midnight`, `sea-mist`) keep their names and values in both modes, for solid fills and the text on them. The light values are the theme's defaults, and the dark values redefine the same tokens under `html[data-theme="dark"]`, in the same file. Tailwind writes shadow values into its `shadow-*` classes, so components use `shadow-(--shadow-card)` and the like, which read the token. `index.html` links the stylesheet itself, so it blocks the first frame in development as in a build. `tokens.test.ts` fails on any color written outside `styles.css`, and `styles.test.ts` checks the contrast pairs under "Colors" in [visual-design.md](visual-design.md). Components, charts, the stage and status lists and the logo use the tokens only: no color values in TypeScript, no Tailwind `dark:` classes, no per-component overrides. The page sets `color-scheme` to match the mode, so the browser's own controls follow it.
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

GitHub Actions (`.github/workflows/ci.yml`) runs one job, `check`, on every push to any branch: it installs gitleaks (checked against the release's checksums) and scans the working tree and the whole history first, so a leaked secret fails the run straight away, then installs Node 26 and the latest uv and runs `npm run check:quick`: every check except the end-to-end tests, which run locally with `npm run check`. It needs no secrets.

`npm install` also installs a lefthook pre-commit hook (`lefthook.yml`): it formats the staged files and stages the result, then runs ESLint and ruff check on them, tsc or ty when frontend or backend files are staged, and gitleaks on the staged changes. It leaves the tests to `npm run check`, so a commit takes a few seconds.

Two Claude Code subagents live in `.claude/agents/`, both on Sonnet, and neither changes code:

- **reviewer** reviews a branch against `main` with `docs/REVIEW.md` and reports its findings by severity: Important, other findings, at most five nits, then a line for each pass. It has Read, Grep, Glob and Bash. A PreToolUse hook in its file (`.claude/hooks/read-only-bash.mjs`) lets its Bash run only commands that read: git subcommands such as diff, log, show, grep, status and blame; `git branch`, `tag`, `remote`, `stash` and `worktree` only to list; and grep, rg, cat, head, tail, ls, find (without `-exec` or `-delete`) and `sed -n` over line ranges. It refuses anything else, output redirected into a file, command substitution, environment variables set before a command, and any command it can't parse.
- **ui-check** opens the running app (`npm run dev`, port 5173) with the Playwright MCP server (`.mcp.json`). It checks every route above, plus an unknown one, in light and dark mode at 1440 by 900, and saves a full-page screenshot of each in the git-ignored `.playwright-mcp/`. It then checks each page against the brand skill, which is preloaded, and this spec's visual design ([visual-design.md](visual-design.md)), and reads the console and the network requests. It reports what's broken, what's off-brand and what differs from the spec. It has Read, Grep, Glob and the Playwright browser tools, with no edit or shell tools. It may open dialogs and menus, but it doesn't submit, save, delete or drag, so the data stays as it was.

`docs/STATUS.md` says how to run the app.

## Tests

- **pytest** (backend): the business rules R1 to R12, the delete rules D1 to D3 and their preview counts, the dashboard figures against a small known data set, the board's ordering, the checks on each endpoint, and that the sample data meets the counts and spreads above.
- **Vitest** (frontend): money and date formatting, the late and due-state labels, the pipeline's totals as cards move, the table search, sort and pages, the form checks, and reading, switching and saving the mode, including storage that's missing, unavailable or holds an unexpected value.
- **Playwright Test** (`e2e/`, in the installed Google Chrome): starts its own backend (port 8100, `e2e/.data/e2e.db`, today fixed to 2026-06-15) and frontend (port 5174), so it never touches `data/`, and resets the data before each test. It covers adding, searching, sorting, paging, editing and deleting in each table; the status filter; dragging a deal between and within columns and the result after a refresh; Won making the contact a customer; logging and completing follow-ups; the dashboard reflecting changes; changes surviving a backend restart; the mode toggle switching to dark and back, the choice kept after a reload and across sections, and light mode on a fresh browser; and no console errors or warnings on any page, in either mode, which fail the test.
