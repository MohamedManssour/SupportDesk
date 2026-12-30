# Verification — SupportDesk 0.3.0

Prepared 28 December 2026. These are implementation checks performed in the build environment, not claims that the learner completed the exercises or supported real customers.

## GitHub Actions update - 29 December 2026

[The first published workflow run](https://github.com/MohamedManssour/SupportDesk/actions/runs/52652669859) passed on both Ubuntu and Windows with Node.js 24. Both jobs installed dependencies and completed type checking, automated tests and the production build. The Windows log records 34 passed tests, zero failures and zero skips, including the diagnostic collector demo. This verifies the packaged workflow on hosted runners; it does not verify live Windows diagnostics or a user workstation.

## Environment

- Linux build environment; Node.js 24.24.0, TypeScript 5.9.3 and Vite 8.4.6.
- PowerShell 7.6.6 on Linux for parsing/executing the collector's demo branch.
- Playwright 1.62.1 with headless Chromium for browser checks.
- No Windows desktop, real printer, M365 tenant or Active Directory domain was available for live checks.

## Automated checks

`npm run check` runs type-checking, the Node test suite and the production build. With PowerShell available, **34 tests passed, zero failed and zero skipped**. The suite covers:

- Create/read/list/search; input normalization and invalid input rejection.
- Status/priority changes, notes and activity.
- Exactly one of two competing updates succeeding; stale evidence updates returning 409.
- Malformed and oversized request bodies.
- Transaction rollback when the activity write fails.
- Persistence after closing/reopening a file-backed database.
- Migration from a table without evidence columns while retaining existing tickets.
- Worksheet validation and independent ticket/verification statuses.
- Diagnostic report validation, duplicate check IDs and unsupported schema versions.
- PowerShell demo JSON/HTML generation; output validated against the server's report schema.
- The shell-independent launcher, paths containing spaces, invalid-port rejection and the early unsupported-Node message. The Node 21 version check was simulated in a child process; this was not a full application run under Node 21.
- Empty dashboard results, selected activity windows and aggregates beyond the inbox's 200-ticket display limit.
- Asset registration, normalization, updates, unique tags, version conflicts and transaction rollback.
- Assignment requirements, impossible dates and warranty/purchase ordering.
- Linked and unlinked requests, active request counts and history retained for retired equipment.
- Stable resolution timestamps after notes; reopening and repeated resolution events.
- Exact age and warranty boundaries, exclusion of retired equipment and unknown warranty dates.
- Simulated versus live-labelled reports and missing verification.
- Inventory pagination, literal search, exports across pages and CSV formula handling.
- Backfilling known legacy resolution events without using later note timestamps.

The collector test reports a skip when PowerShell is not installed. A skip is not a successful collector test. `SUPPORTDESK_PWSH` can identify an installed PowerShell executable for this test. On Windows it otherwise tries `powershell.exe`; on other systems it tries `pwsh`.

The compiled server was also started successfully: database health, the built HTML page and its JavaScript asset returned successful responses. A separate upgrade check created a file-backed database using the actual schema from the previous 0.2 ZIP, then started the new compiled server against it. The existing ticket survived, its resolution time came from the recorded status event, and no sample assets were injected into that existing workspace. After registering an asset and linking the old ticket, a full server stop/start preserved the assignment, activity, link and resolution time.

## API practice exercise

`npm run practice:api` was executed successfully using an isolated in-memory database:

1. Invalid email → 400 `VALIDATION_ERROR`.
2. Corrected email → 201; version 1.
3. First edit → 200; version 2.
4. Old-version edit → 409 `VERSION_CONFLICT`.
5. Read-and-retry → 200; prior priority change preserved.

The temporary database is discarded. This command does not automatically fill in the learner's worksheet.

## Browser checks

The development application was exercised at 1440 × 1100 and a 390-pixel viewport:

- The dashboard opened with six practice tickets, six fictional assets and an honest empty resolution average.
- Switching to seven days displayed seven exact daily rows below the chart.
- A new asset was registered, then assigned to a team with purchase and warranty dates.
- A request created from the asset retained its equipment link.
- An investigation worksheet saved and the supplied simulated diagnostic report imported.
- Resolving that request changed the dashboard backlog and resolution sample; asset assignment changed the equipment count.
- Inventory search and status filters worked, and a downloaded CSV contained only the matching asset.
- Retiring the asset preserved its linked support history.
- Both the assets page and dashboard had no horizontal document overflow at 390 pixels.
- A page reload showed the saved dashboard totals.
- No uncaught page JavaScript errors were recorded.

The earlier 0.2 browser checks also covered malformed JSON, escaped report text, conflicting worksheet drafts and recovery after stopping/restarting the API. Those specific browser scenarios were not all repeated for this dashboard release; the existing automated validation/conflict tests passed as part of the full suite above.

Browser automation used tooling in the build environment; it is not a bundled npm command. The guide and Practice library provide manual reproductions.

## Not yet verified

- Live collection on Windows, permission-restricted accounts, or different Windows versions. The collector demo passed on a hosted Windows runner; live machine and network checks still need separate verification.
- A real DNS/TCP failure on the learner's Windows network, actual disk/memory readings, event-log access or a test print.
- Production security, load/scalability, multi-user isolation, disaster recovery or any public deployment.
- Measured customer adoption, response-time reductions or business outcomes.

Only fictional data and labelled fixtures were used. Screenshots and local test databases from implementation are not bundled as the learner's evidence. The archive excludes dependencies, generated builds and local data; a fresh launch creates six open practice requests awaiting investigation and six fictional assets.
