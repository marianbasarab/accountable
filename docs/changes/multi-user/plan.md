# Plan: sign-in, search and a user menu

This plan builds what `docs/spec.md` and its area files describe for this change, to meet `docs/changes/multi-user/intent.md`. The area files it builds are `accounts.md` (AU1 to AU9, decisions 13 to 17), `search.md` (S1 to S6, decision 18), `shell.md` (G1, G2, G3, G6, G7, G9 to G11, decisions 11 and 12), `data-and-api.md`, `architecture.md` (decisions 5 and 19), `visual-design.md` and `sample-data.md`. Where this plan and the spec disagree, the spec wins, unless building shows the spec is wrong; then the spec is fixed in the same change and the fix is noted in `docs/STATUS.md`.

No code is written yet. Facts this plan relies on, checked while writing it:

- The Supabase project signs its tokens with ES256, and its public key is at `/auth/v1/.well-known/jwks.json`. So the backend can check a token with `SUPABASE_URL` alone.
- The Supabase database runs Postgres 17 with the `en_US.UTF-8` collation and has no tables yet. Its `lower()` handles accented letters (`ZÉPHYR` becomes `zéphyr`), but it sorts in dictionary order (`Éclair` before `zeta`), where SQLite sorts by character code (`Éclair` after `zeta`).
- Today the 108 pytest tests take 1.45 seconds in all, the slowest 0.05 seconds. The slowest of the 323 Vitest tests takes 0.24 seconds. Every existing unit test is already well under a second.
- `crm/seed.py` inserts rows with ids it chooses, and `crm/tables.py` gives `updated_at` an `onupdate`, so any update, the board's renumbering included, moves it. Both matter on this branch (Risks 3 and 5).
- `lib/queries.ts` turns off loading again on window focus, which decision 16 needs on.
- `.claude/hooks/protect-env.mjs` blocks edits to `.env` but allows `.env.example`.

## New dependencies

The intent allows a new dependency only when the plan makes the case. This change needs four:

| Dependency | Part | Why |
|---|---|---|
| `psycopg[binary]` (Python) | Backend core | SQLAlchemy needs a driver to reach Postgres, and none is installed. psycopg 3 is the driver SQLAlchemy documents first, and the binary build needs no compiler on Render or on a laptop. |
| `PyJWT[crypto]` (Python) | Backend core | Checking an ES256 signature needs elliptic curve cryptography, which Python's standard library doesn't have, and checking it by hand would be a security risk. PyJWT is the most used JWT library for Python. Its `PyJWKClient` reads and caches Supabase's public keys, and `[crypto]` brings in `cryptography`. |
| `alembic` (Python) | Backend core | The intent asks for migrations that run on start. Alembic is SQLAlchemy's own migration tool: it records which migrations have run, and it can change a table on SQLite, which plain `ALTER TABLE` can't always do. A runner written by hand would redo that badly. |
| `@supabase/auth-js` (npm) | Frontend sign-in | Signing in, renewing the session before it runs out, sharing it between tabs without two of them spending the same single-use refresh token, and signing out are what Supabase's own auth client does. It's the auth part of `supabase-js` on its own, without the database, storage and realtime clients, which this app doesn't use. |

Nothing else is added. `.env` is read by a small Node script using Node's own `process.loadEnvFile`, not `python-dotenv`. The time zone uses Python's `zoneinfo`.

## Files that change

The files are grouped into nine parts. Each part could be built by its own agent: no file belongs to two parts. A part that works in more than one phase keeps its files throughout. Files a part only reads, such as another part's module, aren't listed under it. The contracts at the end of this section are what the parts build against, so they can work at the same time.

### Part 1: Lead (integration and docs)

Runs the phases, merges the parts, owns the generated files and the docs, and does the checks by hand.

| File | Change |
|---|---|
| `frontend/src/api/openapi.json`, `frontend/src/api/schema.d.ts` | Regenerated with `npm run api:types` after each backend step, and only by the lead, so two parts never write them at once. |
| `docs/spec.md`, `docs/specs/*.md` | Brought in line with the code as built in phase 4. Corrections already known: local sign-in lives in `core/auth.py`, not `testing.py` (`architecture.md`); a person removed from Supabase keeps a session they already have until its token runs out, up to an hour (decision 14); the unit test time limit is checked by a guard (Proof). |
| `docs/STATUS.md` | A line per phase, and new run instructions: `npm run dev` with and without the settings, `npm run dev:local`, `npm run build`, `npm start`, and where the Supabase settings come from. |
| `docs/TECH_STACK.md` | "Keeps the data in a local SQLite database file" and "For now it runs locally" become Postgres on Supabase, SQLite for local mode and the tests, and Render. |
| `AGENTS.md` | Testing: the end-to-end tests run in local mode and never reach Supabase; ui-check runs against `npm run dev:local`. |
| `README.md` | Not changed. `docs/TECH_STACK.md` says it's the course's own guide. |

### Part 2: Backend core (settings, database, migrations, signing in)

| File | Change |
|---|---|
| `pyproject.toml`, `uv.lock` | Add `psycopg[binary]`, `PyJWT[crypto]` and `alembic` with `uv add`. Coverage leaves out `backend/core/migrations/versions/`. |
| `backend/core/config.py` | `database_url()`, turning `postgresql://` into `postgresql+psycopg://`; `supabase()`, which gives the URL and key, `None` for local mode, or raises a settings error naming what's missing when only some are set; `local_mode()`, true with no settings, `ACCOUNTABLE_LOCAL=1` or `ACCOUNTABLE_TEST=1`; `require_supabase()` from `ACCOUNTABLE_REQUIRE_SUPABASE=1`, set by `npm start`; `timezone()` from `ACCOUNTABLE_TIMEZONE`. `today()` and `now()` use the time zone when it's set (decision 5). `now()` is the one clock for every timestamp. |
| `backend/core/db.py` | `make_engine(url)` takes a database URL. For SQLite it keeps turning foreign keys on and adds a `lower()` that uses Python's `str.lower`, so case is folded for accented letters as Postgres does (S2). `create_all` and `drop_all` stay, for the test template only. |
| `backend/core/users.py` (new) | The `users` table on the shared metadata; `save_user(conn, user)`, an insert that updates on conflict (SQLite's and Postgres's own forms, both in SQLAlchemy Core), called only when the token's email or name differs from the last one seen by this process; and `person_name(users_alias)`, the name, or the email when there's no name. |
| `backend/core/auth.py` (new) | `User` (id, email, name). `current_user`, the dependency, and `CurrentUser`, its annotated type. Supabase mode: `PyJWKClient` on the project's keys, accepting only `ES256`, `aud` `authenticated` and `iss` `<SUPABASE_URL>/auth/v1`, with a short leeway. Local mode: HS256 tokens signed with the fixed `LOCAL_SIGNING_KEY`, for Sam Rivera (`local-sam`) and Jo Chen (`local-jo`), password `local-only`, lasting 30 days. The key source can be replaced, so the tests check Supabase-style tokens without the network. A router with `GET /config`, `GET /me` and `POST /local/sign-in` (only in local mode). |
| `backend/core/migrations/env.py`, `script.py.mako` (new) | Alembic's environment, configured in code rather than with an `alembic.ini`, on the shared metadata. |
| `backend/core/migrations/versions/0001_baseline.py` (new) | The four CRM tables as they are on `main`, with their checks and indexes. |
| `backend/core/migrations/versions/0002_people.py` (new) | `users`; `created_by` and `updated_by` on organizations, contacts, deals and activities, with their indexes, in batch mode so SQLite can add the foreign keys. On Postgres only, row-level security on every table, `alembic_version` included, with no policies. |
| `backend/core/migrate.py` (new) | `migrate(engine)`. A database made by `create_all` before this change, with tables but no `alembic_version`, is stamped at 0001 first and then upgraded, so a developer's local data is kept. `reset_schema(engine)` drops every table, `alembic_version` included, and migrates again. |
| `backend/main.py` | `create_app(database_url=None, ...)`. On start: a settings error stops the app with its sentence, local mode is refused when `require_supabase()` is set, migrations run, and the sample data loads if the database is empty. Every CRM router is mounted with the `current_user` dependency, health and config without it. A 401 is answered as "Sign in to continue." When `frontend/dist` exists, its files are served, and any other path outside `/api` gets `index.html`; an unknown `/api` path stays a JSON 404. |
| `backend/testing.py` | The reset endpoint, only in test mode, as now, and `POST /api/test/expired-token`, which gives a stand-in person a correctly signed token that has already run out, for the ended-session test. |
| `backend/tests/conftest.py` | A migrated template database, built once per run and copied for each test. `client` signed in as a test person, `other_client` as a second one, `anon_client` signed out. The Supabase settings, `ACCOUNTABLE_LOCAL` and `ACCOUNTABLE_TIMEZONE` removed from the environment. A guard that fails any network connection outside localhost. A guard that fails any test whose call takes a second or more, off when `CI` is set (Risk 7). Builders `make_*` and `api_*` stay as they are. |
| `backend/tests/test_config.py`, `test_auth.py`, `test_users.py`, `test_migrations.py`, `test_static.py` (new); `test_health.py`, `test_testing.py` | See Proof. |

### Part 3: Backend records (who added and changed them)

| File | Change |
|---|---|
| `backend/crm/tables.py` | `created_by` and `updated_by`, text, referencing `users.id`, matching 0002. `updated_at` loses its `onupdate`, so only the changes AU9 lists move it (decision 17). |
| `backend/crm/stamps.py` (new) | `added(user)` and `changed(user)`: the values that set `created_at`, `created_by`, `updated_at` and `updated_by`, from `config.now()`. Every write in AU9 goes through them. |
| `backend/crm/schemas.py` | `created_at`, `updated_at`, `created_by` and `updated_by` on Organization, Contact, Deal and Activity and the models built on them. |
| `backend/crm/organizations.py`, `contacts.py`, `deals.py`, `activities.py` | Each write takes `user: CurrentUser` and stamps. Reads join `users` twice, aliased, for the two names. D1's unlinked contacts and D2's unlinked deals are stamped with the person deleting. |
| `backend/crm/rules.py` | System entries (A5) and R3's contact are stamped with the person. Renumbering a column (R7, R8) doesn't stamp. The moved deal does. |
| `backend/crm/dashboard.py` | Recent activity carries `created_by`. |
| `backend/crm/seed.py` | The sample data stays without authors. `reset` uses `reset_schema`. After loading on Postgres, each table's id counter is set past the highest id (`setval` with `pg_get_serial_sequence`, through `func`). `npm run seed` refuses when `DATABASE_URL` is set, unless given `--supabase` (decision 19). |
| `backend/tests/crm/test_authorship.py` (new); `test_seed.py`, `test_rules.py`, `test_move.py` | See Proof. Other CRM tests keep passing unchanged through the signed-in `client`. |

### Part 4: Backend search

| File | Change |
|---|---|
| `backend/crm/search.py` (new) | `GET /api/search?q=` (S2, S3, S6). The text is trimmed and lowered in Python, with `%`, `_` and the escape character escaped, and matched with `lower(name) LIKE '%…%'`. Results are ordered by whether the name starts with the text, then by `lower(name)` in code point order (`COLLATE "C"` on Postgres, SQLite's default elsewhere, Risk 4), then by id, with up to 5 per kind. Its response models live in this file. |
| `backend/crm/__init__.py` | Adds the search router to `routers`. |
| `backend/tests/crm/test_search.py` (new) | See Proof. |

### Part 5: Tooling and deploy

| File | Change |
|---|---|
| `package.json` (root) | Scripts only, no dependencies: `dev:api` through `scripts/with-env.mjs`; `dev:local` (backend 8200 with `ACCOUNTABLE_LOCAL=1` and `ACCOUNTABLE_DB=data/local.db`, frontend 5175 in Vite's `local` mode, without reading `.env`); `build` (`npm run build --workspace frontend`); `start` (`scripts/with-env.mjs` with `ACCOUNTABLE_REQUIRE_SUPABASE=1`, Uvicorn on `0.0.0.0` and `PORT` or 8000); `seed` through `scripts/with-env.mjs`, passing `--supabase` on. |
| `scripts/with-env.mjs` (new) | Loads `.env` if it exists, with `process.loadEnvFile`, fills in `PORT` if it's missing, and runs the command it's given, on every operating system. The tests never use it. |
| `frontend/vite.config.ts` | A cache folder for the `local` mode, as for `e2e`; the proxy port from `ACCOUNTABLE_API_PORT` as now. In Vitest, `testTimeout: 1000` when `CI` isn't set (Risk 7). |
| `playwright.config.ts` | The backend's environment keeps `ACCOUNTABLE_TEST=1`, which forces local mode whatever the shell holds, and adds a stand-in password constant for the fixtures. |
| `render.yaml` (new) | One web service on the free plan, Python runtime. Build: install uv, `uv sync --frozen --no-dev`, `npm ci`, `npm run build`. Start: `npm start`. Health check `/api/health`. `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` with `sync: false`; `ACCOUNTABLE_TIMEZONE` with the team's time zone. |
| `.env.example` (new) | The three Supabase settings and `ACCOUNTABLE_TIMEZONE`, with no values, and a comment that `DATABASE_URL` is the session pooler string. |
| `.gitleaks.toml` | Only if gitleaks flags `LOCAL_SIGNING_KEY` or the stand-in password: an allowlist for those two lines, with the reason. |
| `.claude/agents/ui-check.md` | Opens `http://localhost:5175` (`npm run dev:local`), signs in as Sam Rivera, checks the sign-in screen, the search results and the menu too, and switches the theme through the menu. |

### Part 6: Frontend sign-in

| File | Change |
|---|---|
| `frontend/package.json`, `package-lock.json` | Add `@supabase/auth-js`. |
| `frontend/src/lib/auth.ts` (new) | Reads `GET /api/config`. Supabase mode: an auth-js client with the publishable key, `storageKey` `accountable-session`, renewing the session by itself. Local mode: `POST /api/local/sign-in`, keeping `{mode: "local", access_token, expires_at}` under the same key. `useSession()`, `signIn(email, password)`, `signOut()`, `accessToken()` and `endSession(reason)`. Sign-in errors become AU2's sentences. |
| `frontend/src/lib/people.ts` (new) | `initials(name, email)` and `personName(name, email)` (AU7). |
| `frontend/src/api/client.ts` | Sends `Authorization: Bearer` with every request. A 401 calls `endSession('ended')` (AU4). Types for `Me`, `SearchResults` and the new fields. |
| `frontend/src/features/auth/SignInScreen.tsx`, `SignInGate.tsx`, `api.ts` (new) | The sign-in screen (AU2, the "Sign-in screen" layout, the local-mode note); the gate that shows it in place of any route while signed out and the asked-for page after (AU1, AU4); `useMe()`. |
| `frontend/src/App.tsx` | The gate around the routes. |
| `frontend/src/lib/queries.ts` | Loading again on window focus (decision 16). Signing out clears the query cache (AU5). |
| `frontend/src/test/render.tsx`, `frontend/src/test/api.ts` | Rendering signed in by default, with a signed-out option. `mockApi` answers `GET /me` and `GET /config` unless a test says otherwise. |
| `frontend/src/lib/auth.test.ts`, `lib/people.test.ts`, `features/auth/*.test.tsx`, `api/client.test.ts`, `App.test.tsx`, `lib/queries.test.ts` | See Proof. |

### Part 7: Frontend records (who added it, on screen)

| File | Change |
|---|---|
| `frontend/src/components/AddedBy.tsx` (new) | "Added by" and "Last changed by", each with a name, or "Sample data", and a date; "Last changed by" only when `updated_at` is later than `created_at` (AU8). |
| `frontend/src/components/Timeline.tsx` | "· Sam Rivera" after each entry's time, or "· Sample data". |
| `frontend/src/features/organizations/OrganizationPage.tsx`, `contacts/ContactPage.tsx`, `deals/DealPage.tsx` | `AddedBy` at the end of the details (O3, C4, DL5). |
| `frontend/src/features/dashboard/RecentActivity.tsx` | Who added each entry (DB7). |
| `frontend/src/test/records-deals.ts`, `frontend/src/test/records-people.ts` | The new fields on every record built for tests, with some records by a person and some from the sample data. |
| The tests next to each of these files | See Proof. |

### Part 8: Frontend top bar, search box and menu

| File | Change |
|---|---|
| `frontend/src/features/search/SearchBox.tsx`, `SearchResults.tsx`, `api.ts` (new) | The box and its results with cmdk, Radix Popover and TanStack Query, waiting 200ms after typing stops and keeping the last results while the next load (S1 to S6). |
| `frontend/src/components/TopBar.tsx` | Phase 2: places `SearchBox` before "Add deal", 200px to 320px wide. Phase 3: replaces `ThemeToggle` with `UserMenu`. |
| `frontend/src/features/account/UserMenu.tsx` (new) | The initials button and the Radix dropdown: name and email, Light, Dark and System as radio items, and Sign out (G9, AU5). |
| `frontend/src/lib/theme.ts` | `ThemeChoice` is `light`, `dark` or `system`. `chosenTheme()`, `setThemeChoice()` and `useTheme()`. On System it follows `matchMedia('(prefers-color-scheme: dark)')`, changes included. Anything else in storage means System (G10, decisions 11 and 12). |
| `frontend/index.html` | The first-frame script reads the choice and works out the mode, from the device for System. |
| `frontend/src/components/ThemeToggle.tsx`, `ThemeToggle.test.tsx` | Deleted in phase 3. |
| `frontend/src/styles.css`, `frontend/src/styles.test.ts` | Only if the menu or the search results need a token the palette doesn't have. The plan expects none: `sea-green`, `midnight`, `raised`, `row-hover`, `divider` and `ink-muted` cover them. |
| `frontend/src/features/search/*.test.tsx`, `features/account/UserMenu.test.tsx`, `components/TopBar.test.tsx`, `lib/theme.test.ts` | See Proof. |

### Part 9: End-to-end tests

| File | Change |
|---|---|
| `e2e/fixtures.ts` | Before each test: reset, then sign in as Sam Rivera through `POST /api/local/sign-in`, and put the session in local storage with `addInitScript`, so pages open signed in. A `signedOut` option leaves the browser signed out. A `jo` helper gives a second signed-in page. |
| `e2e/helpers.ts` | `api()` sends the token. |
| `e2e/auth.spec.ts`, `e2e/authorship.spec.ts`, `e2e/search.spec.ts` (new); `e2e/theme.spec.ts` (rewritten for the menu); `e2e/smoke.spec.ts`, `e2e/persistence.spec.ts`, `e2e/mockup.spec.ts` | See Proof. The other specs keep passing through the signed-in fixture. |

### Contracts between the parts

- **Backend person** (part 2 for parts 3 and 4): `from backend.core.auth import CurrentUser, User`. `User` has `id: str`, `email: str` and `name: str | None`. A route takes `user: CurrentUser`. `backend.core.users` has `users` and `person_name(alias)`.
- **Schema** (part 2 for part 3): 0002 adds `created_by` and `updated_by`, `Text`, nullable, foreign key to `users.id`, with no delete rule, indexed. Part 3's `tables.py` declares exactly these. `test_migrations.py` fails if the migrated schema and the metadata differ.
- **Test fixtures** (part 2 for parts 3 and 4): `client`, signed in as `User("test-pat", "pat@accountable.test", "Pat Lee")`; `other_client`, as `User("test-kim", "kim@accountable.test", None)`; `anon_client`. `migrate` and `reset_schema` in `backend.core.migrate`.
- **API** (backend for frontend and end-to-end): exactly as `docs/specs/data-and-api.md` gives it. `created_by` and `updated_by` are strings or null. `GET /api/search` gives `{organizations: [{id, name, industry}], contacts: [{id, name, organization_name}], deals: [{id, name, organization_name, stage}]}`. `GET /api/me` gives `{id, name, email}`. `POST /api/local/sign-in` gives `{access_token, expires_at, user: {id, name, email}}`.
- **Session in the browser** (part 6 for parts 8 and 9): `signOut()` and `useMe()` come from part 6. In local mode, local storage key `accountable-session` holds `{"mode": "local", "access_token": "...", "expires_at": <seconds>}`. The end-to-end fixture writes exactly that.
- **Components** (parts 6, 7 and 8 for part 8): `<SearchBox />` and `<UserMenu />` take no props. `initials` and `personName` come from `lib/people.ts`.

## Order of work

Four phases, in the order the person asked for, then the proof. Each phase ends with `npm run check` passing, a line in `docs/STATUS.md` and a commit ("Build: phase 1, sign-in and the database"). Within a phase, the backend parts go first, then the lead regenerates the types, then the frontend and end-to-end parts. Parts in the same step run at the same time.

### Phase 1: sign-in and the database

1. **Part 2, the contracts first.** `core/auth.py` with `User`, `CurrentUser` and local tokens; `core/users.py`; `core/migrate.py` with 0001 and 0002; the auth dependency on every CRM router; the new `conftest.py`. Every existing test must still pass through the signed-in `client`. Commit.
2. **At the same time:**
   - Part 2: the settings and their errors, Supabase token checks, `/config`, `/me` and `/local/sign-in`, saving people, the time zone, row-level security, serving the built frontend, and stamping an existing local database at 0001.
   - Part 3: the authorship columns, `stamps.py`, every write and read, the board's renumbering left alone, the seed's id counters and the `--supabase` refusal.
   - Part 5: `with-env.mjs`, the scripts, `vite.config.ts`, `playwright.config.ts`, `render.yaml` and `.env.example`.
3. **Lead:** `npm run api:types`, then `npm run check:quick`.
4. **At the same time:**
   - Part 6: `auth.ts`, `people.ts`, the client's token and 401, the sign-in screen and the gate, loading again on focus, and the test helpers.
   - Part 7: `AddedBy`, timelines, the record pages and recent activity.
   - Part 9: the signed-in fixture, `api()` with the token, `auth.spec.ts` (everything but signing out), `authorship.spec.ts` and the persistence test.
5. **Lead, by hand, against Supabase.** The person creates two users in Supabase's dashboard, one with a display name, and puts the three settings in `.env`; an agent can't edit `.env`. Then:
   - `npm run dev`. The migrations create the tables and the sample data loads. In Supabase, check that the tables exist with row-level security on and no policies, and that a select with the publishable key through the data API returns nothing.
   - Sign in as both people in two browsers. Add a deal and an activity in one, and see them with the right name in the other after a refresh. Adding a record after seeding shows the id counters were moved past the sample data.
   - Stop, run `npm run build` and `npm start`, and do the same at `http://localhost:8000` (success criterion 6).
   - Remove the Supabase settings and see `npm run dev` come up in local mode. Leave one out and see the message naming it.
   - Use the app end to end in local mode in both modes, as the definition of done asks.

### Phase 2: search

1. **Part 4:** `search.py` and its tests. **Lead:** `npm run api:types`.
2. **At the same time:**
   - Part 8: `SearchBox`, its results and its tests; the top bar's search box and its widths at 1280px and 1440px.
   - Part 9: `search.spec.ts`.
3. **Lead, by hand, against Supabase:** search for the same texts in local mode and on Supabase (`ze`, `ZE`, a name with an accent added for the purpose and then deleted, `%`, `_`), and compare the results and their order.

### Phase 3: the user menu

1. **At the same time:**
   - Part 8: the theme choice in `theme.ts` and `index.html`, `UserMenu`, `ThemeToggle` taken out, and their tests.
   - Part 9: `theme.spec.ts` rewritten for the menu, signing out added to `auth.spec.ts`, and `mockup.spec.ts` updated for the new top bar.
2. **Lead, by hand:** switch macOS between light and dark with the app open on System, and see it follow at once. Choose Dark, close the browser, reopen, and check it's still Dark. Sign out and check the sign-in screen keeps the theme. Sign in as the other person and check nothing from before shows.

### Phase 4: proof and handover

1. **Part 5:** `.claude/agents/ui-check.md` for the local app.
2. **Lead:**
   - Run `npm run check`.
   - Start `npm run dev:local` and run the ui-check subagent. Fix what it finds.
   - Write the spec corrections from the code as built.
   - Update `docs/TECH_STACK.md`, `AGENTS.md` and `docs/STATUS.md`.
   - Compare the light mode with the mockup's top bar, which now has the search box.
3. **Deploy**, after the review: the person creates the Render service from `render.yaml`, enters the three settings in Render's dashboard and signs in at the onrender.com address. This plan doesn't do it: it publishes the app, and it needs the person's Render account.

## Risks

1. **A local-mode token accepted in production.** Local tokens are signed with a key that's in the repo, so anyone could make one. Supabase mode accepts only `ES256` with a key from the project's public keys, never `HS256`. `npm start` sets `ACCOUNTABLE_REQUIRE_SUPABASE=1`, so it can't fall back to local mode. `/local/sign-in` exists only in local mode. `test_auth.py` proves a local token is refused in Supabase mode, and so are a token signed with another key, `alg: none`, an expired token and one for another audience.
2. **The tests reach Supabase.** `conftest.py` removes the settings and blocks any connection outside localhost. The tests never read `.env`. Playwright passes the shell's environment to its servers, so a `DATABASE_URL` exported in the shell would reach them. `ACCOUNTABLE_TEST=1` forces local mode whatever else is set, and `test_config.py` proves it. CI has no secrets to leak.
3. **Postgres id counters left behind by the seed.** The seed inserts its own ids, so on Postgres the next new organization would collide with id 1. After loading, the seed moves each counter past the highest id. SQLite doesn't need this, so pytest can't prove it. Phase 1's check by hand adds a record on Supabase after seeding.
4. **Search ordering differs between the databases.** Supabase sorts in dictionary order and SQLite by character code. Search sorts `lower(name)` with `COLLATE "C"` on Postgres, which is character code order, as on SQLite. SQLite's built-in `lower()` folds only A to Z, so `db.py` replaces it with Python's `str.lower`, which matches Postgres for accented letters. Rare letters, such as the German ß or the Turkish dotted I, may still fold differently, which this plan accepts. Phase 2 compares both databases by hand.
5. **`updated_at` moving on every update.** Its `onupdate` would mark every deal in a column as changed when one card moves, against decision 17. Part 3 takes `onupdate` off and stamps explicitly. `test_authorship.py` proves the renumbered deals keep their stamp.
6. **Migrations on existing databases.** A developer's `data/accountable.db` was made by `create_all` and has no `alembic_version`. `migrate()` stamps it at 0001 when its tables exist, so 0002 only adds to it. Its records then show "Sample data" as their author. That's local data only, and it's told to the person in the reply. On SQLite, 0002 uses Alembic's batch mode for the foreign keys. `test_migrations.py` covers an empty database, a database made the old way, and running twice.
7. **The one-second limit for each unit test.** Alembic and copying a database file add time to every test. The migrated template is built once per run and copied for each test, which takes a few milliseconds. A guard in `conftest.py` fails a pytest test whose call takes a second or more, and Vitest gets `testTimeout: 1000`. Both are off on CI, where the machine is slower and a test that passes here would fail there for no real reason. Each phase reports the slowest five tests in `docs/STATUS.md`.
8. **Render's build.** Render's Python runtime is expected to have Node, and the build installs uv with pip. This can only be proven by deploying. If Node is missing, the fallback is a Docker service in `render.yaml`, which would change one part of this plan. Render reaches Supabase over IPv4, so `DATABASE_URL` must be the session pooler string, and `.env.example` and `docs/STATUS.md` say so. On the free plans, Render sleeps after 15 minutes without a request, taking up to a minute to wake, and Supabase pauses a project after about a week without activity.
9. **Sessions in several tabs.** Supabase refresh tokens can be used once. auth-js shares the session between tabs and renews it in one at a time, which is one reason to use it (New dependencies). An end-to-end test opens two tabs and reloads both after a forced renewal.
10. **A person removed from Supabase keeps a session they already have.** The backend checks the token's signature and doesn't ask Supabase on every request, so a removed person's session lasts until its token runs out, an hour at most. That's fine for a small team. The spec is corrected to say so (Part 1).
11. **The time zone.** `ACCOUNTABLE_TIMEZONE` needs the team's zone in `render.yaml`, and the person hasn't given it yet. Timestamps stay naive datetimes, as now, in the team's time, from `config.now()`. On Windows, `zoneinfo` needs the `tzdata` package for a named zone; it's only needed when the setting is set, which it isn't on a laptop.
12. **Saving the person on every request.** Writing to `users` on every request would slow the API. `save_user` writes only when the email or name differs from what this process last saw, and its insert updates on conflict, so two first requests at once don't fail.
13. **The top bar at 1280px.** The search box and the initials button take space from the sections. The search box shrinks to 200px. The end-to-end tests check that the top bar doesn't overflow at 1280px, and ui-check looks at it.
14. **Generated types written by two parts.** Only the lead runs `npm run api:types`, after each backend step, and `test_openapi.py` fails if they're out of date.
15. **The built frontend hiding API errors.** A catch-all that returns `index.html` could answer an unknown `/api` path with a page. `test_static.py` proves an unknown `/api` path is a JSON 404, and that `/deals/3` gets the page.

## Proof

Every test below runs in `npm run check`, without Supabase or the internet. The checks by hand in phases 1 to 3 cover what only Supabase and a real browser can show.

### pytest (backend)

| File | Proves |
|---|---|
| `test_config.py` | No settings is local mode. All three is Supabase mode. One or two gives an error naming the ones missing. `ACCOUNTABLE_TEST=1` and `ACCOUNTABLE_LOCAL=1` force local mode even with all three set. `require_supabase()` refuses local mode with a clear message. `postgresql://` URLs get the psycopg driver. `today()` and `now()` follow `ACCOUNTABLE_TIMEZONE` (a fixed instant near midnight gives a different date in `Pacific/Auckland` and `America/Los_Angeles`), and the local date without it (decision 5). |
| `test_auth.py` | Every CRM route and `/api/me` and `/api/search` answer 401 with "Sign in to continue." with no token, a malformed one, an expired one, one signed by another key, `alg: none`, one for another audience, and, in Supabase mode, a local-mode HS256 token. A token made with a test key pair through the replaceable key source is accepted in Supabase mode, and the person is its `sub`, `email` and `user_metadata.display_name`. Health and config need no token. `/config` gives `local` or the URL and publishable key, never anything else. `/local/sign-in` signs in both stand-in people, refuses a wrong password with AU2's sentence, and doesn't exist in Supabase mode. A body or query naming another person changes nothing (AU6). |
| `test_users.py` | The first request adds the person. A changed display name or email updates the row. An unchanged token doesn't write. A person with no name is shown by their email. |
| `test_migrations.py` | An empty database migrates to head, and the schema matches the metadata (Alembic's `compare_metadata` finds nothing). A database made by the old `create_all`, with records, is stamped and upgraded and keeps its records. Running twice changes nothing. `reset_schema` leaves an empty, migrated database. |
| `test_static.py` | With a built `dist`, `/` and `/deals/3` give `index.html`, files under `/assets/` are served, and `/api/nope` is a JSON 404. Without `dist`, only the API is served. |
| `test_health.py`, `test_testing.py` | Health needs no token. The reset and expired-token endpoints exist only in test mode; reset still reloads the sample data, and the expired token is refused with a 401. |
| `crm/test_authorship.py` | Adding each kind of record records the person and the time in both pairs of fields. Editing records the editor, and the creator stays. A second person's edit shows both names. A move on the board stamps the moved deal and leaves the other deals in both columns as they were (decision 17). R3's contact, D1's unlinked contacts and D2's unlinked deals are stamped with the person. A system entry is added by the person whose change wrote it. Ticking a follow-up stamps the activity. Responses give names, emails for people with no name, and null for sample records. The dashboard's recent activity carries the names (AU8, AU9). |
| `crm/test_search.py` | Part of a name in any case finds an organization, a contact and a deal (success criterion 4). Accented letters fold both ways (`zé`, `ZÉ`). Starts-with comes first, then code point order, with `Éclair` after `zeta`. Up to 5 per kind, with empty groups as empty lists. One character, or two spaces, gives empty lists. `%` and `_` match only themselves. A record just added is found and one just deleted isn't (S6). The second line's fields are right. Signed out is refused. |
| `crm/test_seed.py` | The sample data has no authors. Loading into an empty migrated database works. `npm run seed`'s entry point refuses with `DATABASE_URL` set and no `--supabase`, and goes ahead with it (with the reset itself replaced, so nothing reaches a database). The id counter step runs only on Postgres. |
| `crm/test_rules.py`, `crm/test_move.py` | The existing rule and board tests, with the person passed in, and the renumbering left without a stamp. |
| Every other existing test | Passes unchanged through the signed-in `client`, showing that signed in, everything works as before (success criterion 2). |

### Vitest (frontend)

| File | Proves |
|---|---|
| `lib/people.test.ts` | Initials for "Sam Rivera", "Cher", a name with extra spaces, and no name (the email's first letter). The name or the email. |
| `lib/auth.test.ts` | Local mode signs in, keeps the session under `accountable-session`, gives the token and signs out. Supabase mode builds auth-js with the publishable key and that storage key, with auth-js replaced by a stub. Sign-in errors become AU2's three sentences. A stored session that's unreadable or expired counts as signed out. `endSession` signs out and says why. |
| `api/client.test.ts` | Every request sends the token. A 401 ends the session with the "ended" reason. Other errors are as before. |
| `features/auth/SignInScreen.test.tsx` | The fields, the empty-field errors, the wrong-password and unreachable messages, the button reading "Signing in" and disabled while waiting, the line about getting an account, the local-mode note only in local mode, and the ended-session message (AU2, AU4). |
| `features/auth/SignInGate.test.tsx` | Signed out, a deep link shows the sign-in screen and keeps the address; after signing in, that page renders. Signed in, the page renders. A 401 during use brings the screen back with the ended message (AU1, AU4). |
| `App.test.tsx`, `lib/queries.test.ts` | Routes sit behind the gate. Queries load again on window focus. Signing out clears the cache (AU5, decision 16). |
| `components/AddedBy.test.tsx` | "Added by" with name and date. "Last changed by" only after a change. "Sample data" for no author (AU8). |
| `components/Timeline.test.tsx`, `features/dashboard/RecentActivity.test.tsx`, the three record page tests | Each entry and page shows who added it (O3, C4, DL5, A3, DB7). |
| `features/search/SearchBox.test.tsx` | No call below two characters. One call after typing stops, not one per key. Groups in order, empty groups left out, the matched part in semibold, each kind's second line, the empty and error messages, the last results kept while loading. Down, Up, Enter, a click, Escape twice and a click outside behave as S5 says. Opening a result goes to its page and clears the box (S1 to S5). |
| `features/account/UserMenu.test.tsx` | The initials and the accessible label. The name and email. The current theme checked. Choosing one applies it and closes the menu. The keyboard, and focus back on the button after Escape. Sign out calls `signOut` (G9, AU5). |
| `lib/theme.test.ts` | Nothing stored is System. System follows a stubbed `matchMedia` and its change event. Light and Dark ignore the device. The choice is saved. Storage that's missing, blocked or holds junk gives System with no error. The `index.html` script, run as the old test does, draws the right first frame for each case, System on a dark device included (G10, decisions 11 and 12). |
| `components/TopBar.test.tsx` | The search box, "Add deal" and the initials button in that order, and no mode toggle (G1). |
| `styles.test.ts`, `tokens.test.ts` | Still pass: no color outside `styles.css`, and every contrast pair holds, Midnight on Sea Green for the initials included. |

### Playwright (end-to-end, local mode)

| File | Proves |
|---|---|
| `auth.spec.ts` | Signed out, each of the eight routes and an unknown one shows the sign-in screen with no console errors. Every API route refuses without a token. A wrong password shows its message. Signing in from a deep link lands on that page. The session survives a reload and a new tab. Two tabs share it after a forced renewal (Risk 9). A session whose token has run out (put in storage from `POST /api/test/expired-token`) brings back the screen with the ended message on the next request, and signing in returns to the same page. Signing out shows the screen, and signing in as Jo afterwards shows Jo's name and nothing cached from Sam (AU1 to AU6, success criterion 2). |
| `authorship.spec.ts` | Sam adds an organization, a contact, a deal and an activity, and each shows "Added by Sam Rivera". Jo edits the deal and moves it on the board, and its page shows both names. Another deal in the same column shows no "Last changed by". Sample records show "Sample data". The timeline and the dashboard's recent activity show the names (AU8, AU9, success criterion 3). |
| `search.spec.ts` | Typing part of a name in any case finds an organization, a contact and a deal, by mouse and by keyboard, and opens each one's page. A record just added is found. No match shows the message. The top bar doesn't overflow at 1280px (S1 to S6, success criterion 4). |
| `theme.spec.ts` (rewritten) | A fresh browser follows an emulated dark device on System, and changes when the emulation changes. Light and Dark from the menu switch at once and keep the page, scroll and typed text. The choice is kept after a reload, across sections, after signing out (the sign-in screen draws in it from the first frame) and after a backend restart. Junk in storage gives System. Every screen in dark mode, the sign-in screen, menu and search results included, with no console errors (G9 to G11, success criterion 5). |
| `persistence.spec.ts` | Changes, and the session, survive a backend restart. |
| `smoke.spec.ts` | Every page loads signed in and the sign-in screen loads signed out, with no console errors or warnings (G6). |
| `mockup.spec.ts` | Screenshots of the dashboard and pipeline in both modes, with the new top bar, to compare by eye with the mockup. |
| Every other existing spec | Passes unchanged through the signed-in fixture. |

### By hand

- Phase 1: Supabase end to end with two real people, row-level security closing the data API, the id counters, the built app with `npm start`, the settings errors, and local mode end to end in both modes (success criterion 6).
- Phase 2: the same searches compared on SQLite and Supabase.
- Phase 3: the device's own setting followed live, the choice kept after closing the browser, and switching people on one browser.
- Phase 4: `npm run check` passing with and without the settings in `.env` (success criterion 1), and ui-check on `npm run dev:local`.

### Traceability

| Spec | Built in | Proved by |
|---|---|---|
| AU1, AU4 | Phase 1, part 6 | `SignInGate.test.tsx`, `auth.spec.ts` |
| AU2 | Phase 1, parts 2 and 6 | `test_auth.py`, `SignInScreen.test.tsx`, `auth.spec.ts` |
| AU3 | Phase 1, part 6 | `auth.test.ts`, `auth.spec.ts`, `persistence.spec.ts` |
| AU5 | Phases 1 and 3, parts 6 and 8 | `queries.test.ts`, `UserMenu.test.tsx`, `auth.spec.ts` |
| AU6 | Phase 1, part 2 | `test_auth.py`, `auth.spec.ts` |
| AU7 | Phase 1, parts 2 and 6 | `test_users.py`, `people.test.ts` |
| AU8, AU9, decision 17 | Phase 1, parts 3 and 7 | `test_authorship.py`, `AddedBy.test.tsx`, `authorship.spec.ts` |
| Decisions 13, 14 | Phase 1, part 2 | `test_users.py`, `test_authorship.py` |
| Decision 15 | Phase 1, parts 2 and 5 | `test_config.py`, `test_auth.py`, by hand |
| Decision 16 | Phase 1, part 6 | `queries.test.ts`, by hand |
| Decision 5 | Phase 1, part 2 | `test_config.py` |
| Decision 19 | Phase 1, parts 3 and 5 | `test_seed.py` |
| S1 to S6, decision 18 | Phase 2, parts 4 and 8 | `test_search.py`, `SearchBox.test.tsx`, `search.spec.ts`, by hand |
| G1 | Phases 2 and 3, part 8 | `TopBar.test.tsx`, `search.spec.ts` |
| G9 | Phase 3, part 8 | `UserMenu.test.tsx`, `theme.spec.ts` |
| G10, G11, decisions 11 and 12 | Phase 3, part 8 | `theme.test.ts`, `theme.spec.ts`, by hand |
| G2, G3, G6, G7 | Phases 1 to 3 | `smoke.spec.ts`, `search.spec.ts`, `authorship.spec.ts` |
| Data model, migrations, row-level security | Phase 1, parts 2 and 3 | `test_migrations.py`, by hand on Supabase |
| API | Phases 1 and 2, parts 2 to 4 | `test_auth.py`, `test_search.py`, `test_static.py`, `test_openapi.py` |
| Running it as Render does | Phase 1, part 5 | by hand with `npm start`; on Render at Deploy |
