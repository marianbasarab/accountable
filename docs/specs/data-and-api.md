# Data model and API

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md).

## Data model

Postgres on Supabase, or a SQLite file in local mode and in the tests (decision 15), through SQLAlchemy Core table definitions in the backend. The same definitions and queries work on both, and SQLite connections turn foreign keys on. Every table has `created_at` and `updated_at` timestamps, and every table except `users` has an integer `id` primary key.

Numbered migrations create and change the tables. They run in order when the backend starts, and the database records which ones have run, so none runs twice and a change to a table keeps the data.

On Postgres, row-level security is on for every table, with no policies, so Supabase's own data API, which anyone with the publishable key can call, returns nothing from them. The backend connects as the owner of the tables, through `DATABASE_URL`, and row-level security doesn't limit the owner.

**users**

| Column | Type | Rules |
|---|---|---|
| id | text | primary key: the person's id in Supabase (the token's `sub`), or a stand-in person's fixed id in local mode |
| email | text | required, from the token |
| name | text | optional, the display name from the token |

A row is added the first time a person makes a request, and its email and name are brought up to date whenever the token's differ (decision 14). Rows are never deleted.

**Who added and changed it**: organizations, contacts, deals and activities each also have these two columns (AU8, AU9):

| Column | Type | Rules |
|---|---|---|
| created_by | text | references users, the person who added it; null for the sample data |
| updated_by | text | references users, the person who last changed it; the same as `created_by` when it's added |

`updated_at` and `updated_by` change together, and only for the changes AU9 lists, so renumbering a column on the board leaves both as they were (decision 17). A record has been changed since it was added when its `updated_at` is later than its `created_at`.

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

Every route except `GET /api/health` and `GET /api/config` needs a valid token in an `Authorization: Bearer` header, and answers 401 with "Sign in to continue." without one (AU6). Every organization, contact, deal and activity in a response includes `created_at`, `updated_at`, `created_by` and `updated_by`; each of the last two is the person's name, or their email when they have no name, or null for the sample data.

The built app serves the frontend from the same address: any path outside `/api` returns the page, so links and refreshes work, and an unknown `/api` path is a 404.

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
| `GET /api/search?q=` | `{organizations, contacts, deals}`: up to 5 of each whose name matches, in the order S3 gives, with what each result's second line needs; fewer than two characters after trimming gives three empty lists (S2) |
| `GET /api/me` | the person signed in: `{id, name, email}`, with `name` null when Supabase has no display name |
| `GET /api/config` | what the browser needs to sign in: `{"mode": "supabase", "supabase_url": ..., "supabase_publishable_key": ...}`, or `{"mode": "local"}`; needs no sign-in |
| `POST /api/local/sign-in` | `{email, password}`: signs in a stand-in person and returns their token; only exists in local mode (decision 15) |
| `GET /api/health` | `{"status": "ok"}`, to check the backend is up; needs no sign-in |
| `POST /api/test/reset` | reloads the sample data; only exists when `ACCOUNTABLE_TEST=1`, for the end-to-end tests |

The backend decides what "today" is (decision 5) and sends it in the dashboard response, so the frontend never works out late or overdue on its own clock. List responses include `is_late` for deals and `is_overdue` for follow-ups.
