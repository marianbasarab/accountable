# Data model and API

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md).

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
