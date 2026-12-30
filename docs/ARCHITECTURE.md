# Architecture and decisions

## One request, end to end

```mermaid
sequenceDiagram
    actor Customer
    participant UI as React
    participant API as Express
    participant DB as PostgreSQL
    Customer->>UI: Submit request
    UI->>API: POST /api/tickets with JSON
    API->>API: Validate fields
    API->>DB: Begin transaction
    API->>DB: Insert request and activity
    DB-->>API: Commit saved records
    API-->>UI: 201 with request details
    UI-->>Customer: Show reference and request
```

The development browser talks to Vite, which forwards `/api` to Express. The built version is served entirely by Express. This avoids adding a permissive CORS policy to the first milestone.

## Data model

`tickets` has a UUID primary key, a human-readable sequence number, customer fields, category, status, priority, version, and timestamps. `ticket_events` has a foreign key to its ticket and records creation, changes, and notes. One ticket has many events.

Database constraints restrict status/category/priority values and required field lengths. An index supports status/date access; another supports activity lookup. The current literal substring search has a result limit of 200 and is suitable for a small demo, not a demonstrated large-scale search system. Full-text search and pagination are future improvements.

## Why PGlite for this milestone?

- A beginner can run the application with Node, without installing and configuring a separate database service.
- It runs actual PostgreSQL, including SQL transactions and constraints, in the Node process.
- Tests can start isolated databases without cloud credentials.
- Data is persisted in a local folder.

Trade-off: this is an embedded single-process database setup. It does not demonstrate separate database-server administration, connection pooling, multi-instance writes, managed backups, or production durability. Before public business use, introduce server PostgreSQL and rerun integration tests against it. SQL portability helps, but migration is work that must be verified.

## Why TypeScript and Zod?

TypeScript catches incompatible data shapes in our code before execution. It is not runtime validation. Zod checks HTTP input at runtime. Database constraints provide another layer of integrity. Each layer has a separate purpose.

## Why explicit SQL?

The learner can see how a request turns into an insert, select, or update. An ORM could reduce repetition later, but explicit parameterised queries make the storage behaviour visible now.

## Why transactions?

Creating a ticket also creates activity. Updating a ticket can create one or more events. These writes must succeed together. A failed later write must not leave a partial earlier write. One integration test forces such a failure.

## Why a version number?

Imagine two browser tabs both loaded version 1. The first saves a change, producing version 2. The second still submits version 1. The SQL update includes `WHERE id = $1 AND version = $4`; if it updates zero records, the API returns 409. The interface refreshes and asks the person to try again.

This is optimistic concurrency control. It prevents silent lost updates. It does not authenticate a user, merge conflicting edits, or solve every concurrency problem.

## How the interface avoids stale results

Search requests are briefly debounced. Each fetch effect uses an AbortController so an older search response cannot overwrite a newer one. The details panel is shown only when its ticket ID matches the selected ID. Note editing lives inside a panel keyed by ticket ID, so switching tickets starts a fresh note input.

## Current access boundary

The server binds to 127.0.0.1. There is no login or authorisation in this milestone. A person who can access the demo API can read and update its records. `Demo staff` is a fixed display label, not an authenticated identity. Activity history is useful for learning, but it is not a tamper-proof audit log.

The next milestone will add verified identities, sessions, customer/staff permissions, private customer views, and access-control tests before any real business data is used.

## Optional AI direction (not part of this release)

Staff will add approved business documentation. The server will retrieve authorised passages, call a model API, and return a draft with source references for staff review. Customer messages and retrieved text must be treated as untrusted data. The system will not allow those texts to change permissions or issue arbitrary actions. Evaluation will include missing information, irrelevant documents, misleading instructions, and unsupported claims.

No model API is called by this release. No AI output is simulated as if it were real.

## Version 0.2 evidence flow

The UI passes the worksheet or diagnostic JSON plus the ticket version to a PUT route. Zod validates the payload; `saveEvidence` stores JSONB and an activity note in a transaction. The two evidence column names are selected in code. Existing databases gain nullable columns through an additive startup migration.

`EvidencePanel` keeps the draft version separate from the latest ticket version. A 409 refreshes the saved data without discarding the draft. The user can review the saved worksheet and explicitly load it. Reports cannot be attached while an unsaved worksheet is being edited. Save before switching tickets; switching unmounts that ticket's draft.

The PowerShell collector is a separate, manually run tool. It produces a reviewed file, not a remotely executed command or automatic repair. Reports are schema-validated untrusted data. React escapes rendered text; the standalone HTML generator HTML-encodes report fields. A source label is not verified provenance. The current report is replaceable, and activity is not a complete revision archive.

## Support-first scope

The earlier AI-assistant roadmap remains a possible future direction. Version 0.3 extends the diagnostic lab with support operations and equipment tracking. The next practical step is to complete the user's Windows runs and evidence log; authentication must precede public use.

## Version 0.3 dashboard and equipment

`assets` stores a manually entered equipment register. Its UUID remains stable when a tag is renamed, and a nullable foreign key on `tickets.asset_id` connects cases to equipment. One asset can have many tickets; each ticket has at most one asset. `asset_events` records registration and edits. Retirement keeps the asset and its links. Updates use the same version-checking and transactional activity pattern as tickets.

Asset search is paginated separately from the ticket inbox. CSV export applies the same search and status filters but includes every matching asset. Fields are quoted and escaped, and formula-like values are prefixed before export.

The dashboard runs aggregate SQL across the database, so the inbox's 200-row limit cannot truncate its totals. A transaction groups the snapshot queries. The UI requests a fresh snapshot on opening, on date-window changes, manually and every 30 seconds while visible. It keeps the last successful figures with an error message if a refresh fails. Charts include a daily data table and do not manufacture past activity.

`resolved_at` measures creation-to-latest-resolution for currently resolved tickets. A note changes `updated_at` but leaves `resolved_at` alone. Reopening clears it; resolving again records a new time. The daily trend counts structured `ticket_events.new_status = 'resolved'` events, so it can count repeat resolutions of one ticket. These are different measures and are labelled separately.

The additive migration recognises exact status-change messages emitted by earlier releases and backfills known resolution timestamps from those events. It never substitutes `updated_at` for an unknown resolution. Older resolved tickets without reliable timing stay visible but are excluded from the average. Startup can run the migration repeatedly without resetting existing timestamps or asset records.

Equipment assignments, verification results and report source labels remain user-entered information. No device discovery, authenticated inventory agent or asset-to-report identity verification is implied. See [the dashboard guide](DASHBOARD-AND-ASSETS.md) for the metric definitions and demonstration sequence.
