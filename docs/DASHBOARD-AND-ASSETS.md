# Dashboard and equipment workflow

Version 0.3 adds an operations dashboard and a linked equipment register to the existing support lab. The dashboard opens first. Use **All requests** to return to the original ticket workspace, and **Assets** for equipment.

## What the dashboard shows

| Measure                 | Definition                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| Unresolved requests     | Every saved ticket whose current status is Open or In progress                                                |
| High priority           | High-priority tickets that are still unresolved                                                               |
| Requests aged 3+ days   | Unresolved tickets created at least 72 hours ago; this is not an SLA breach                                   |
| Average time to resolve | Time from creation to latest resolution, for tickets currently resolved within the chosen window              |
| Equipment in use        | Assets manually assigned In use, compared with all tracked assets including retired equipment                 |
| Intake and resolutions  | Daily creations and resolution events, grouped by UTC day; re-resolving a reopened ticket adds an event       |
| Priority and age        | The current unresolved workload, independent of the chart's date window                                       |
| Evidence                | Current worksheets, verification results and latest reports; live-labelled and simulated reports are separate |
| Warranty attention      | Non-retired assets whose warranty has expired or will expire within the next 30 UTC calendar days             |

All snapshot measures use the whole database, not the first 200 tickets displayed in the inbox. Search filters in the inbox do not narrow the dashboard. The 7/30/90-day selector changes only the trend and average-resolution sample. The daily chart has an expandable table with exact values.

No recorded resolutions means the average displays a dash, not an invented zero. Notes, diagnostic imports and priority changes do not reset a ticket's resolution time. Reopening clears its current resolution timestamp. Known status-change events from earlier releases provide a migration timestamp; older resolved tickets without a known event are excluded from the average and identified in the definitions.

The dashboard refreshes on opening, on changing its time window, manually, and every 30 seconds while the page is visible. A failed refresh displays an error and labels any retained figures as the last successful update. It is not a push or WebSocket feed.

## Register equipment

1. Open **Assets → Add asset**.
2. Give it a unique tag such as `MY-LAB-01`. Tags are normalized to uppercase.
3. Enter a descriptive name, equipment type, location and condition. Model and serial number are optional.
4. Choose **In stock**, **In use**, **Maintenance** or **Retired**. An asset in use requires an assigned person or team.
5. Add purchase/warranty dates if known. The app rejects impossible dates and a warranty end before purchase.
6. Save and inspect the asset's activity and details.

Use fictional records. This is a manually maintained register, not automatic device discovery, M365 inventory, procurement, or live hardware monitoring. Retirement preserves the record and linked tickets; no delete operation is provided. The asset log records changes but has no authenticated staff identity or tamper-proof guarantee.

Search matches tags, names, models, serial numbers, people and locations literally, including `%` characters. Status filtering and pagination are supported. **Export CSV** includes all records matching those filters, not only the current page. Fields are quoted, and formula-like values are prefixed to prevent spreadsheet execution when opened in a spreadsheet application.

## Connect equipment to support work

- From an asset's detail panel, select **Create linked request**. The new ticket receives that asset link.
- For an existing ticket, open **Linked equipment**, search for the tag, and choose the asset. Select **No asset linked** to remove a link.
- The asset panel lists up to 50 recent related requests, with a total count. Its active-request count excludes resolved tickets.
- A ticket can link to one asset; an asset can have many tickets. The association uses an asset ID, so renaming its tag does not break links.
- An imported diagnostic report is not automatically tied to a device by its alias. Review its origin yourself; a ticket-to-asset link does not prove where a report came from.

## A ten-minute demonstration to practise

1. Register a fictional laptop as In stock.
2. Change it to In use and assign it to a fictional training team.
3. Add a warranty date within the next 30 days and check Warranty attention on the dashboard.
4. Create a linked support request from the asset.
5. Complete the investigation and retest using one of the existing practice articles.
6. Resolve the request. Return to the dashboard and inspect the changed backlog, resolution sample and chart.
7. Reopen it. Observe that it returns to the active queue and leaves the current-resolution average.
8. Export the inventory with the asset's tag in the search filter. Confirm the CSV matches the visible filter.

These are lab exercises, not real incidents. Record your actual results in `MY-EVIDENCE-LOG.md`.

## How the new code fits together

1. `server/schema.sql` adds assets, asset activity, a ticket asset reference, resolution timestamps and structured status events. It does not replace existing tickets or investigations.
2. `shared/assets.ts` and `shared/dashboard.ts` define the contracts used by the UI and API.
3. `server/assets.ts` validates inventory, prevents duplicate tags, updates records and activity in a transaction, detects stale versions and produces CSV.
4. `server/dashboard.ts` aggregates SQL across the whole database in a transaction. It fills missing chart dates with zero and keeps metric definitions explicit.
5. `src/Dashboard.tsx` renders cards, a trend chart, inventory distribution, priority/age breakdowns and attention lists.
6. `src/AssetManager.tsx` supplies registration, edits, filtering, pagination and linked-ticket views. `src/AssetLink.tsx` manages ticket-to-equipment associations.
7. The existing status update records a real resolution timestamp only on a transition to Resolved. A structured status event powers the trend, avoiding interpretation of free-text notes.
8. New integration tests check date boundaries, empty data, more than 200 tickets, CSV handling, inventory conflicts, ticket links, rollback and legacy timing migration.

## Interview examples

After doing the work yourself, explain one specific case:

> “I used a support dashboard to connect ticket workload with an equipment register. I registered a fictional laptop, assigned it to a team and created a linked incident. I verified that resolving and reopening the ticket changed the queue and resolution statistics as expected.”

A useful design decision to explain: counting the first screen of tickets would undercount larger workspaces, so dashboard queries aggregate all records in the database. Another: `updated_at` changes when notes are added, so it cannot reliably measure resolution time.

Describe it as an AI-assisted lab. Show your own evidence and changes. Do not claim a real fleet, staff response-time improvement, automated monitoring or customer adoption.

## Updating your Windows copy

1. Stop SupportDesk with **Ctrl+C**.
2. Back up the existing `data` folder.
3. Replace the project's source files with the updated archive, keeping your existing `data` folder in the `supportdesk` directory. The archive includes no database.
4. Check `node --version`. Use Node.js **24 LTS**; the previous Node 21 `styleText` failure is not fixed by reinstalling packages under Node 21. The development launcher now gives a clear version message before starting.
5. Run `npm.cmd ci`, then `npm.cmd run dev`, and open `http://127.0.0.1:5173` on the same computer.

The migration runs on startup. An existing workspace may show zero assets until you register equipment; that is correct. A completely new workspace contains six explicitly fictional assets and six open practice tickets. No historical ticket volumes or resolved incidents are fabricated to fill the charts.
