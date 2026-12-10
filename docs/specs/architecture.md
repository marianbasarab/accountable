# How it's built, run and tested

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md). Decision numbers are shared across the whole spec.

## Decisions

- **5. "Today" is the date in the team's time zone.** Late deals, overdue follow-ups, the 12-month window and close dates set on Won or Lost all use it. The time zone is `ACCOUNTABLE_TIMEZONE`, a name such as `Europe/London`, set in `render.yaml` for the deployed app. When it isn't set, as on a developer's computer, today is the computer's local date. The whole team shares the one time zone.
- **19. `npm run seed` resets Supabase only when asked by name.** It resets the local SQLite file. When `DATABASE_URL` is set it stops and says why, unless it's run as `npm run seed -- --supabase`, because that replaces the whole team's data.

## Architecture

### Backend (`backend/`)

- FastAPI app, run by Uvicorn on port 8000 in development. In the built app it also serves the frontend (see "Running it as Render does").
- Code is grouped by business area, so a later area (such as ERP) sits beside the CRM without touching it: a small shared `core/` (settings, today's date, the database connection, signing in) and one package per area. Today there's one area, `crm/`.
- `core/config.py`: settings from the environment.
  - `DATABASE_URL` is the Postgres database on Supabase. Without it, the database is a SQLite file: `ACCOUNTABLE_DB`, or `data/accountable.db` by default, git-ignored. The tests use their own file.
  - `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are the Supabase project's address and its publishable key, the only key the browser gets. The three Supabase settings come together: with some but not all of them, the backend stops on start with a message naming the ones missing. With none, it runs in local mode (decision 15), and so it does with `ACCOUNTABLE_LOCAL=1` whatever else is set. Local mode always uses the SQLite file and never reaches Supabase.
  - `ACCOUNTABLE_TIMEZONE` sets today's time zone (decision 5), `ACCOUNTABLE_TODAY` fixes today's date as `YYYY-MM-DD` for tests, and `ACCOUNTABLE_TEST=1` turns on local mode and the reset endpoint. `today()` is the only place the app reads the date.
  - `npm run dev` and `npm start` read `.env`. The tests never read it, so they behave the same whatever it holds and never reach Supabase. `.env.example` lists every setting, with no values.
- `core/auth.py`: a dependency on every router except health and config. It takes the token from the `Authorization` header and checks it. With Supabase, it checks the token's ES256 signature against the project's public keys, read from `SUPABASE_URL` at `/auth/v1/.well-known/jwks.json` and kept in memory, fetched again only when a token names a key it doesn't have. It also checks that the token hasn't expired and is for a signed-in person (`aud` is `authenticated`). It takes the person's id (`sub`), email and display name (`user_metadata.display_name`) from the token and brings their `users` row up to date (decision 14). In local mode, the backend signs and checks its own tokens for the two stand-in people, with a fixed key kept in the repo, since local mode holds no real data. Routes get the person from this dependency and nowhere else.
- `core/db.py`: the one shared SQLAlchemy metadata every area's tables join, the engine for `DATABASE_URL` or the SQLite file, and a connection per request.
- `core/migrations/`: the numbered migrations (see the data model in [data-and-api.md](data-and-api.md)).
- `main.py` mounts each area's routers under `/api`, turns validation errors into plain sentences, such as "Name is required", and serves the built frontend when `frontend/dist` exists. `openapi.py` writes the OpenAPI document for `npm run api:types`, and `testing.py` holds the reset endpoint and local sign-in.
- In `crm/`, one module per kind of record holds its routes, its queries and its delete rules, and `crm/search.py` holds the search across them; the business rules shared across records are plain functions in `crm/rules.py`, so pytest can test them directly. No service, repository or base classes.
- On start, the backend runs the migrations not yet run, then loads the sample data if there are no organizations, contacts, deals or activities yet. Supabase gets the sample data this way on the first start.
- `crm/seed.py`: builds the sample data, deterministic from a fixed random seed with dates relative to today. `npm run seed` drops every table, runs the migrations again and loads it (decision 19).

### Frontend (`frontend/`)

- React, TypeScript and Vite. In development, Vite serves on port 5173 and passes `/api` to the backend. In the built app, FastAPI serves the files Vite builds.
- Shared UI in `src/components/` and `src/lib/`, and one folder per feature in `src/features/`, mirroring the backend's areas. Each feature folder holds its pages, its form and its data hooks.
- The API's TypeScript types are generated from FastAPI's OpenAPI document (`npm run api:types`), never written by hand.
- Libraries, chosen as popular and well supported:
  - **React Router** for the pages.
  - **TanStack Query** for loading and saving data. After a change it refreshes the queries that depend on it, so timelines, counts and the dashboard stay current, and it loads them again when the window comes back into focus, so teammates' changes show (decision 16).
  - **TanStack Table** for search, sorting, pages and the table columns. Every row is loaded once, and search, sort and pages are worked out in the browser.
  - **dnd-kit** (`@dnd-kit/core` and `@dnd-kit/sortable`) for the pipeline.
  - **Recharts** for the line and bar charts. The funnel and the open pipeline bar are plain styled elements, as in the mockup.
  - **Radix UI** primitives for dialogs, confirmation dialogs, menus (the user menu included), popovers, checkboxes and tooltips, which handle focus and the keyboard. Stage, status and activity type use a native select or radio buttons.
  - **cmdk** for the searchable organization and contact pickers and the top bar's search results.
  - **React Hook Form** with **Zod** for forms and their checks, the sign-in form included.
  - **date-fns** for dates, **lucide-react** for icons, **Sonner** for short confirmations ("Deal saved").
  - **Tailwind CSS** with the brand's colors, fonts and radii as theme tokens.
  - **Fontsource** packages for Instrument Sans, Instrument Serif and JetBrains Mono, so the fonts are bundled.

- **Colors live in one place**, `src/styles.css`, as tokens named for their role: `ink` and `ink-muted`; the surfaces `page`, `panel`, `raised`, `picker`, `field`, `well`, `ghost` and `ghost-hover`, `row-hover`, `divider`, `faint`, `icon-bg`, `input-line`, `checkbox-line`, `chart-cursor`, `overlay` and `focus`; each brand color's `-tint` and `-ink`; `stage-{id}`, `stage-{id}-tint` and `stage-{id}-ink` for the six stages; and the `shadow-*` shapes. The brand colors themselves (`sea-green`, `marigold`, `coral`, `cerulean`, `raspberry`, `midnight`, `sea-mist`) keep their names and values in both modes, for solid fills and the text on them. The light values are the theme's defaults, and the dark values redefine the same tokens under `html[data-theme="dark"]`, in the same file. Tailwind writes shadow values into its `shadow-*` classes, so components use `shadow-(--shadow-card)` and the like, which read the token. `index.html` links the stylesheet itself, so it blocks the first frame in development as in a build. `tokens.test.ts` fails on any color written outside `styles.css`, and `styles.test.ts` checks the contrast pairs under "Colors" in [visual-design.md](visual-design.md). Components, charts, the stage and status lists and the logo use the tokens only: no color values in TypeScript, no Tailwind `dark:` classes, no per-component overrides. The page sets `color-scheme` to match the mode, so the browser's own controls follow it.
- **The theme** chosen is kept in local storage (key `accountable-theme`) as `light`, `dark` or `system`; nothing stored means System. The mode on screen is the `data-theme` attribute on `<html>`, `light` or `dark`. A few lines of script in `index.html`, before the app loads, read the choice, work out the mode, from the device's `prefers-color-scheme` for System, and set it, so the first frame is drawn in the right mode (G10). `src/lib/theme.ts` reads, saves and applies the choice, and on System follows changes to the device's setting. The menu uses it. The theme adds no dependency.
- **Signing in** lives in `src/lib/auth.ts`. It reads `GET /api/config` first. With Supabase, it signs in, renews the session and signs out through Supabase Auth's own API, with the publishable key. In local mode it signs in through `POST /api/local/sign-in`. It keeps the session in local storage (key `accountable-session`), sends the token with every API request, and ends the session when the API answers 401 (AU4). Signing out clears TanStack Query's cache (AU5). The sign-in screen wraps every route, so no page loads data while signed out.

| Route | Page |
|---|---|
| `/` | Dashboard |
| `/organizations`, `/organizations/:id` | Organizations table, organization page |
| `/contacts`, `/contacts/:id` | Contacts table, contact page |
| `/deals`, `/deals/:id` | Deals table, deal page |
| `/pipeline` | Pipeline board |

An unknown route shows a short "Page not found" with a link to the dashboard, and so does a record that no longer exists. Signed out, every route shows the sign-in screen instead (AU1).

### Commands

| Command | Does |
|---|---|
| `npm run dev` | installs whatever is missing, then starts the backend and the frontend together, using `concurrently`, and prints the address to open. With the three Supabase settings in `.env` it uses Supabase for the data and signing in; without them it runs in local mode on `data/accountable.db` |
| `npm run dev:local` | starts the app in local mode on its own ports (backend 8200, frontend 5175) and its own database (`data/local.db`), whatever `.env` holds, so it never reaches Supabase; ui-check uses it |
| `npm run build` | builds the frontend into `frontend/dist` |
| `npm start` | runs the built app the way Render does: it reads `.env`, needs the three Supabase settings, runs the migrations, and serves the frontend and the API from FastAPI on one port (`PORT`, 8000 by default) |
| `npm test` | runs pytest, Vitest and Playwright Test in turn, stops at the first suite that fails and exits non-zero; pytest and Vitest each fail below 80% unit test coverage; `npm run test:api`, `test:web` and `test:e2e` run one part |
| `npm run check` | runs every check in turn and exits non-zero if any fails, listing which passed and which failed: Prettier and ESLint (recommended TypeScript, React Hooks and accessibility rules) on the frontend and its end-to-end tests, ruff format and ruff check on the backend, a cyclomatic complexity of at most 15 per function (ESLint's `complexity`, ruff's C901), tsc and ty, gitleaks over the working tree and the git history (the git-ignored `.env`, installed packages and build output are allowed), then `npm test`. `npm run check:quick` does the same without the end-to-end tests |
| `npm run format` | fixes the formatting with Prettier and ruff format |
| `npm run seed` | resets the local database to the sample data; with `DATABASE_URL` set, only as `npm run seed -- --supabase` (decision 19) |
| `npm run api:types` | after an API change, regenerates `frontend/src/api/openapi.json` and its TypeScript types; a pytest fails if they're out of date |

### Running it as Render does

`render.yaml` describes one web service on Render's free plan. Its build installs the Python and Node packages and runs `npm run build`, its start command is `npm start`, and its health check is `/api/health`. It answers at its onrender.com address. `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are listed with no values (`sync: false`) and entered in Render's dashboard. `ACCOUNTABLE_TIMEZONE` is set in the file. `DATABASE_URL` is Supabase's session pooler connection string, as the direct connection needs IPv6 and Render connects over IPv4. On the free plan the service sleeps after 15 minutes without a request, and the first page after that can take up to a minute to load.

GitHub Actions (`.github/workflows/ci.yml`) runs one job, `check`, on every push to any branch: it installs gitleaks (checked against the release's checksums) and scans the working tree and the whole history first, so a leaked secret fails the run straight away, then installs Node 26 and the latest uv and runs `npm run check:quick`: every check except the end-to-end tests, which run locally with `npm run check`. It needs no secrets.

`npm install` also installs a lefthook pre-commit hook (`lefthook.yml`): it formats the staged files and stages the result, then runs ESLint and ruff check on them, tsc or ty when frontend or backend files are staged, and gitleaks on the staged changes. It leaves the tests to `npm run check`, so a commit takes a few seconds.

Two Claude Code subagents live in `.claude/agents/`, both on Sonnet, and neither changes code:

- **reviewer** reviews a branch against `main` with `docs/REVIEW.md` and reports its findings by severity: Important, other findings, at most five nits, then a line for each pass. It has Read, Grep, Glob and Bash. A PreToolUse hook in its file (`.claude/hooks/read-only-bash.mjs`) lets its Bash run only commands that read: git subcommands such as diff, log, show, grep, status and blame; `git branch`, `tag`, `remote`, `stash` and `worktree` only to list; and grep, rg, cat, head, tail, ls, find (without `-exec` or `-delete`) and `sed -n` over line ranges. It refuses anything else, output redirected into a file, command substitution, environment variables set before a command, and any command it can't parse.
- **ui-check** opens the app that `npm run dev:local` starts (port 5175), which never reaches Supabase, with the Playwright MCP server (`.mcp.json`), and signs in as Sam Rivera. It checks the sign-in screen, every route above, plus an unknown one, and the search results and the menu, in light and dark mode at 1440 by 900, and saves a full-page screenshot of each in the git-ignored `.playwright-mcp/`. It then checks each page against the brand skill, which is preloaded, and this spec's visual design ([visual-design.md](visual-design.md)), and reads the console and the network requests. It reports what's broken, what's off-brand and what differs from the spec. It has Read, Grep, Glob and the Playwright browser tools, with no edit or shell tools. It may open dialogs and menus, but it doesn't submit, save, delete or drag, so the data stays as it was.

`docs/STATUS.md` says how to run the app.

## Tests

None of the tests reads `.env` or reaches Supabase or the internet, so `npm run check` and CI need no secrets. Every pytest and Vitest test, old and new, runs in under a second on a developer's computer, because CI runs on a much slower machine.

- **pytest** (backend), on SQLite: the business rules R1 to R12, the delete rules D1 to D3 and their preview counts, the dashboard figures against a small known data set, the board's ordering, the checks on each endpoint, and that the sample data meets the counts and spreads above. Also: every route but health and config refusing a missing, malformed, expired or wrongly signed token, or one for another audience, using keys the test makes itself; the person taken from the token and the `users` row kept up to date; the settings that stop the start; who added and last changed each record, as AU8, AU9 and decision 17 say; the search's matching, accents, `%` and `_`, groups, limits and order; the migrations on an empty database; and `npm run seed` refusing a `DATABASE_URL` without `--supabase`.
- **Vitest** (frontend): money and date formatting, the late and due-state labels, the pipeline's totals as cards move, the table search, sort and pages, the form checks, and reading, choosing and saving the theme, System following the device and its changes, and storage that's missing, unavailable or holds an unexpected value. Also: initials, the sign-in form's messages, the session kept, renewed and ended, and the search results' groups and keyboard.
- **Playwright Test** (`e2e/`, in the installed Google Chrome): starts its own backend (port 8100, `e2e/.data/e2e.db`, today fixed to 2026-06-15) and frontend (port 5174) in local mode, so it never touches `data/` or Supabase, and resets the data before each test. A helper signs in as a stand-in person before each test that needs it. It covers adding, searching, sorting, paging, editing and deleting in each table; the status filter; dragging a deal between and within columns and the result after a refresh; Won making the contact a customer; logging and completing follow-ups; the dashboard reflecting changes; changes surviving a backend restart; every route showing the sign-in screen when signed out, a wrong password, signing in and landing on the page asked for, and signing out; who added and last changed a record, with both stand-in people; the top bar's search finding an organization, a contact and a deal by part of a name in any case, by mouse and by keyboard; the theme menu switching to Light, Dark and System, System following an emulated device setting, the choice kept after a reload and across sections, and System on a fresh browser; and no console errors or warnings on any page, signed in or out, in either mode, which fail the test.
