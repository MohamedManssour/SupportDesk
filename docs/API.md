# API contract — version 0.3

Base URL in local development: `http://127.0.0.1:3001`. The React client uses relative `/api` URLs via Vite's development proxy.

| Method | Route                    | Input                                           | Success                                   |
| ------ | ------------------------ | ----------------------------------------------- | ----------------------------------------- |
| GET    | `/api/health`            | None                                            | 200 with database/AI availability         |
| GET    | `/api/tickets`           | Optional `status` and `search` query parameters | 200 with tickets and search-scoped counts |
| POST   | `/api/tickets`           | New-ticket JSON                                 | 201 with ticket and events                |
| GET    | `/api/tickets/:id`       | UUID                                            | 200 with ticket and events                |
| PATCH  | `/api/tickets/:id`       | Current version plus status and/or priority     | 200 with updated detail                   |
| POST   | `/api/tickets/:id/notes` | `{ "body": "Internal note text" }`              | 201 with updated detail                   |

Creation payload:

```json
{
  "customerName": "Alex Morgan",
  "customerEmail": "alex@example.com",
  "subject": "Question about my booking",
  "description": "Could you help me change the date of my booking?",
  "category": "booking"
}
```

Update payload:

```json
{ "version": 1, "status": "in_progress" }
```

`version` must be the version most recently read. Creation always starts as `open` with `normal` priority; clients cannot override server-managed fields through the creation endpoint.

Valid statuses: `open`, `in_progress`, `resolved`. Priorities: `low`, `normal`, `high`. Categories: `general`, `billing`, `booking`, `returns`, `technical`.

The server trims text, normalises email case, rejects unexpected body fields, caps request bodies at 32 KiB, and applies field limits. User values are passed as SQL parameters. Search is literal and case-insensitive across reference number, subject, customer name/email, and description. Search by the numeric part of the displayed reference, e.g. `1001`.

List results are capped at the newest 200 matches. Counts apply to the search across all statuses, so the sidebar can show other available status filters. The footer shows the displayed count and total for the selected status.

| Status | Meaning                                                              |
| ------ | -------------------------------------------------------------------- |
| 400    | Invalid data, invalid UUID/filter, or malformed JSON                 |
| 404    | Missing ticket or API route                                          |
| 409    | Ticket version changed; fetch current data before retrying           |
| 413    | Request body exceeds the configured size limit                       |
| 500    | Unexpected server failure; internal details are logged on the server |

Errors use `{ "error": { "code": "...", "message": "...", "fields": {} } }`; `fields` is present for validation errors when applicable.

All API responses disable caching. Notes are local internal records and do not send email. Authentication, rate limiting, idempotent submission keys, and paginated results are planned, not implemented.

## Evidence endpoints

`PUT /api/tickets/:id/investigation` accepts:

```json
{
  "version": 1,
  "investigation": {
    "symptom": "The browser shows a version conflict.",
    "impact": "One technician is editing an old copy.",
    "stepsTried": "Compared two updates using the same version.",
    "findings": "The first update changed the version.",
    "resolution": "Reviewed current data and retried the change.",
    "verification": "The first change remained after the retry.",
    "userUpdate": "The reviewed update is now saved.",
    "verificationStatus": "passed"
  }
}
```

All seven text fields are required, may be empty for a draft, and have a 2,000-character limit. Verification is `not_tested`, `passed` or `failed`. Passed requires at least ten characters each in findings, resolution and verification. This validates documentation, not truth. Saving a worksheet does not change ticket status.

`PUT /api/tickets/:id/diagnostics` accepts `{ "version": 2, "report": { ... } }`. For a report example see `samples/diagnostic-demo.json`.

- `schemaVersion`: exactly 1.
- `source`: `live` or `demo-fixture`; this is supplied metadata, not attestation.
- `collectedAt`: UTC ISO timestamp; `deviceAlias`: 1–60 characters.
- `checks`: 1–12 checks, each with a unique lowercase alphanumeric/hyphen ID (max 40), label (1–80), status, summary (1–300) and details (0–1,500).
- Check status: `ok`, `warning`, `error`, or `unavailable`.
- Unexpected fields are rejected. Total request limit remains 32 KiB.

Each evidence save requires the ticket's current version, increments it, updates its timestamp, and adds one activity note in the same transaction. A missing ticket gives 404; an outdated version gives 409 without changing evidence. Attachments replace the one current report. Full report/worksheet revision history is not retained.

Detail responses now include `investigation` and `diagnosticReport`, initially null. List entries retain the smaller ticket shape without evidence. Health reports `milestone: 3`, `database: embedded-postgresql`, and `aiEnabled: false`.

## Operations and inventory (0.3)

- `GET /api/dashboard?days=7|30|90` returns whole-workspace snapshot metrics, a UTC daily trend and attention lists. The default window is 30 days. See `DASHBOARD-AND-ASSETS.md` for metric definitions.
- `GET /api/assets?search=&status=&limit=50&offset=0` lists equipment. Omit `status` to include all statuses. Limit is 1–200. Counts apply to the current search/status filters; active ticket counts exclude resolved requests.
- `GET /api/assets/export.csv` accepts the same filters and exports every match, regardless of limit/offset. It quotes fields and neutralises formula-like spreadsheet cells.
- `POST /api/assets` accepts `AssetInput` from `shared/assets.ts` and returns 201 with asset, linked requests and activity.
- `GET /api/assets/:id` returns details, the latest 20 asset updates, up to 50 recent linked requests and the total linked count.
- `PUT /api/assets/:id` accepts `{ "version": 1, "asset": { ... } }`. Updates require the current asset version, save an activity entry transactionally and return 409 on a conflict or duplicate tag.

Required inventory fields are assetTag, name, type, status and condition. Optional text defaults to empty and dates default to null. Valid statuses: in_stock, in_use, maintenance, retired. An in-use asset requires an assigned person/team. Dates must be actual YYYY-MM-DD dates, with warranty expiry on or after purchase when both are supplied. Unexpected fields are rejected.

Ticket creation and updates now accept optional `assetId` (UUID or null). A nonexistent asset is rejected; null unlinks it. An update still requires the ticket version. Detail responses include the current linked asset summary; each ticket includes `assetId` and `resolvedAt`. Resolution timestamps change only on a status transition, not on notes, diagnostic imports or asset links. Structured status events preserve resolution-event counts through reopening.

There is no DELETE endpoint for equipment. Use Retired to preserve the record and its ticket relationships. Dashboard and inventory endpoints have the same local, unauthenticated boundary as the existing app.
