# SupportDesk: build, learn and interview guide

**Version 0.3.0 · Updated 28 December 2026**

This project is for your first IT-support, service-desk and technical-support applications. The main skill to demonstrate is a repeatable process: understand the problem, collect evidence, choose an action, verify the outcome and explain it to the user.

You are starting with an AI-assisted implementation. Your next job is to run it, understand one workflow at a time, reproduce the exercises and make a small change you can explain. You do not need to pretend that you independently wrote every line.

## 1. Understand what you have

SupportDesk now has an operations dashboard and asset inventory alongside two connected support tools:

- **The support workspace:** a web application that stores tickets, investigation notes and diagnostic reports.
- **The Windows collector:** a PowerShell script that reads selected system information and writes JSON plus an HTML report. You review the files and choose whether to attach the JSON to a ticket.

The script does not automatically repair anything. It does not restart services, delete files, change DNS, install software or send reports to a cloud service. It makes a DNS lookup and, if that succeeds, a TCP connection to port 443 on the chosen target. A network test is a real network action, even though system settings are unchanged.

Six practice cases cover invalid form input, conflicting edits, API availability, disk space, DNS/connectivity and printing evidence. The **Dashboard** shows workload, trends, resolution timing and equipment status. **Assets** manages equipment assignments, condition, warranty dates and related requests. The supplied Windows report is explicitly simulated. Initial tickets are exercises awaiting your own investigation.

## 2. Install and launch

1. Install **Node.js 24** using the Windows installer from [nodejs.org](https://nodejs.org/en/download). Node runs the server; npm installs its packages.
2. Install [VS Code](https://code.visualstudio.com/) if you need an editor. Reopen it after installing Node.
3. Right-click the project ZIP and select **Extract All**. In VS Code choose **File → Open Folder** and open `supportdesk`, the folder containing `package.json`.
4. Open **Terminal → New Terminal** and run these lines separately:

```powershell
node --version
npm.cmd ci
npm.cmd run dev
```

5. Open **http://127.0.0.1:5173**. Keep the terminal running. Stop with **Ctrl+C**.

`127.0.0.1` means your own computer. It is not a public portfolio link. The development UI uses port 5173; the API uses 3001. Vite forwards `/api` requests from the UI to the API.

If `npm.ps1` is blocked, use `npm.cmd` as shown. If the old `spawn cmd.exe ENOENT` problem returns after installing dependencies, run `node .\scripts\dev.mjs` directly. The preserved launcher starts Node child processes without relying on a command shell.

**Updating an older copy:** stop it and back up its `data` folder first. Keep that folder when updating source files. Startup adds the new columns without deleting tickets. Existing databases do not receive replacement sample data; use **Practice library → Create practice request** to add the new exercises.

## 3. Use the project before reading its code

1. Click **All requests** in the sidebar, then open KB-01 or create it from the Practice library. The app now opens on the dashboard.
2. Read the description. Change the status to **In progress**.
3. Add an internal note stating the first check you plan to perform.
4. Start the investigation worksheet with the symptom and impact. Leave verification as **Not tested**.
5. Save, refresh the page and confirm your entries remain.

| Field               | What belongs here                                               |
| ------------------- | --------------------------------------------------------------- |
| Symptom             | What the person observed, including the exact error             |
| Impact and scope    | Who is affected, what is blocked and why you chose the priority |
| Investigation steps | Each check and the result it produced                           |
| Findings            | What the evidence supports; distinguish facts from a hypothesis |
| Action taken        | The fix, workaround or escalation actually performed            |
| Retest evidence     | The original task repeated, with expected and actual results    |
| User update         | A short explanation the requester can understand                |

**Passed** requires findings, action and retest descriptions of at least ten characters each. This is a documentation check, not proof that a fix worked. Ticket status is separate, so you must choose when resolution is appropriate.

## 4. How it was built, step by step

This sequence covers the original foundation and the new support features. Follow one step at a time with the file open in VS Code.

### A. Define the problem and information

A support case needs more than a title and a closed status: another technician needs to understand the checks, evidence, action and outcome.

`shared/tickets.ts` defines the shapes of a ticket, activity event, investigation and diagnostic report. A TypeScript interface describes the fields a value should have. A report contains `source`, `collectedAt`, `deviceAlias` and an array of checks.

**Explain it:** “I started with the information a technician needs to hand a case to another person.”

### B. Create storage

`server/schema.sql` defines `tickets` and `ticket_events`. Each event refers to a ticket. This release adds JSONB columns for the investigation and diagnostic report. JSONB stores structured JSON in PostgreSQL while the API validates its shape.

The migration uses `ADD COLUMN IF NOT EXISTS`, so an older database gains the fields without replacing existing tickets. Data persists under `data/supportdesk`. Do not manually edit those files or open two app instances against the same directory.

**Explain it:** “Tickets and activity are separate records. The new evidence fields were added without deleting earlier requests.”

### C. Add the API

`server/app.ts` connects HTTP requests to operations. `src/api.ts` contains the calls made by the browser.

| Action                 | Request                              | Result                    |
| ---------------------- | ------------------------------------ | ------------------------- |
| Create ticket          | `POST /api/tickets`                  | 201 and saved ticket      |
| Load ticket            | `GET /api/tickets/:id`               | 200 and details           |
| Change status/priority | `PATCH /api/tickets/:id`             | 200 or a version conflict |
| Save investigation     | `PUT /api/tickets/:id/investigation` | 200 and updated evidence  |
| Attach diagnostic JSON | `PUT /api/tickets/:id/diagnostics`   | 200 and current report    |

An API is an agreed way for programs to communicate. HTTP is the request/response protocol; JSON is the data format used here.

### D. Validate input on the server

`server/validation.ts` uses Zod to inspect incoming data. It rejects invalid email addresses, unexpected fields, invalid report formats, duplicate check IDs and incomplete claims of passed verification. JSON requests are limited to 32 KiB; the file picker limits diagnostic files to 24 KiB.

Browser validation helps people, but a caller can bypass the form. TypeScript checks our source code; Zod checks the actual data received at runtime.

**Explain it:** “I checked input on the server because the form can be bypassed. A typed codebase does not make external JSON trustworthy.”

### E. Save related changes together

`server/tickets.ts` performs SQL operations. Saving evidence updates the ticket and appends an activity entry inside a **transaction**: both writes succeed, or both are rolled back. A test deliberately makes the activity write fail and confirms the earlier write was undone.

SQL values are passed as parameters, separate from SQL instructions. The two possible evidence column names are chosen in application code, not copied from user input.

**Explain it:** “I wanted saved evidence and its activity entry to agree, even if one database write failed.”

### F. Protect against an older edit

Each ticket has a version number. If two tabs load version 1, the first successful update creates version 2. The second tab still submits version 1, so its update receives **409 Conflict**.

The database update checks the ticket ID and version. The investigation form preserves its unsaved text on a conflict and shows the saved worksheet for review. **Load saved worksheet** explicitly replaces your draft; copy any draft text you need before clicking it.

**Explain it:** “The version check prevents silent lost updates. It detects a conflict; it does not automatically merge edits.”

### G. Build the interface

`src/App.tsx` manages the list, selection and errors. `src/TicketPanel.tsx` presents a ticket. `src/EvidencePanel.tsx` provides the worksheet and report import. `src/PracticeLibrary.tsx` displays the six articles in `shared/practice.ts`.

React displays diagnostic strings as text, including strings that resemble HTML. The app does not execute an uploaded report. Format validation still cannot prove who generated a report or whether its measurements are genuine.

Save before switching requests. A failed save preserves your draft, but switching tickets starts the other ticket's form.

### H. Add the Windows collector

`toolkit/Collect-SupportDiagnostics.ps1` reads seven areas: operating system, available memory, system-drive space, Print Spooler state, DNS, TCP port 443 and recent System-event metadata. It omits event messages, usernames and the actual device hostname; you supply a fictional alias.

Results are **ok**, **warning**, **error** or **unavailable**. Missing access to a log is unavailable, not healthy. Low-space and low-memory thresholds are lab heuristics. A successful TCP connection does not prove a website, TLS handshake, proxy or printer works.

The script produces UTF-8 JSON for the app and escaped HTML for a person. Its demo branch produces labelled fixtures; its live branch requires Windows.

### I. Test successful and failed operations

Tests cover the API, database, transaction rollback, older updates, migration, persistence and the shell-independent launcher. An optional PowerShell test runs the demo branch. See `docs/VERIFICATION.md` for the checks actually executed.

**Explain it:** “I tested failure paths as well as successful saves, particularly conflicting edits and database rollback.” Say you personally ran a check only after doing so yourself.

## 5. Complete the API exercise

With the app running, open a second terminal:

```powershell
npm.cmd run practice:api
```

This starts an isolated local API with a temporary database and shuts it down after these checks:

1. Invalid email → **400**: bad input refused.
2. Corrected email → **201**: ticket created at version 1.
3. First priority edit → **200**: ticket becomes version 2.
4. Another edit using version 1 → **409**: old update rejected.
5. Read the latest version and retry → **200**: the original priority remains.

Write your observations in KB-01 and KB-02. Explain why the responses differ. The command does not complete your worksheets automatically. Then reproduce KB-02 in two browser tabs using the article in the app.

For KB-03, follow the article's two-terminal setup: keep the UI running, stop only the API, observe the error, restart it and retest. Do not delete the database as a troubleshooting shortcut.

## 6. Run the Windows collector

First generate simulated output:

```powershell
powershell.exe -NoProfile -File .\toolkit\Collect-SupportDiagnostics.ps1 -Demo
```

It prints JSON and HTML paths under `data/diagnostics`. Open the HTML and confirm it says **SIMULATED SAMPLE**. In a ticket, expand **Diagnostic report**, choose the JSON and click **Attach diagnostic report**. You can also import `samples/diagnostic-demo.json` directly.

For your own Windows computer, omit `-Demo`:

```powershell
powershell.exe -NoProfile -File .\toolkit\Collect-SupportDiagnostics.ps1 -DeviceAlias LAB-PC-01
```

Use a normal terminal first. Missing permissions should appear as unavailable checks. Review output before sharing. The default network target is `example.com`; use only targets you are allowed to test.

For a controlled DNS failure without changing settings:

```powershell
powershell.exe -NoProfile -File .\toolkit\Collect-SupportDiagnostics.ps1 -DeviceAlias LAB-PC-01 -TargetHost no-such-host.invalid
```

Compare it with the default run. The script skips its TCP check when DNS fails.

If your personal computer blocks the downloaded script, read it first. Remove its download mark with `Unblock-File -LiteralPath .\toolkit\Collect-SupportDiagnostics.ps1`. If it is still blocked, inspect `Get-ExecutionPolicy -List`. On a computer you own, you can allow reviewed local scripts for this session with `Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned`, then run `& .\toolkit\Collect-SupportDiagnostics.ps1 -Demo` in that same terminal. Do not change a managed school's or employer's policy. You can continue using the supplied fixture while arranging an approved environment.

Live Windows collection still needs your own test. A real test print is required to verify printing; if you have no printer, leave that outcome untested.

## 7. Make a change you understand

Start small: add a fifth troubleshooting step to KB-01 in `shared/practice.ts`, explaining how to identify whether an error came from the browser or API. Refresh the UI and confirm the article changed. Next, rewrite one example user update in your own words.

If objects, arrays and functions are unfamiliar, run `npm.cmd run lesson:basics` and read `lessons/01-javascript.mjs`. Continue Java for school. This project does not require postponing data-structures preparation or starting Rust now.

## 8. Keep evidence of your own work

Use `docs/MY-EVIDENCE-LOG.md`. For each case record the date, environment, exact steps, expected result, actual result and one lesson. Use fictional data in screenshots. Include an unresolved issue and explain when you would escalate it.

Keep your own contributions separate from the supplied implementation. Six practice cases do not mean you resolved six real customer incidents.

## 9. Practise a five-minute interview demonstration

1. **30 seconds:** explain the support problem and local lab setting.
2. **60 seconds:** open a case and explain impact, priority and checks.
3. **60 seconds:** attach a reviewed report; distinguish a warning from a diagnosis. Clearly identify a simulated report.
4. **60 seconds:** show the 409 exercise and explain why preserving a newer change matters.
5. **60 seconds:** show retest evidence, a user update and your own source change.
6. **30 seconds:** state limitations and your next improvement.

Aim to explain this without reading an answer word for word.

## 10. Interview wording and likely questions

After completing the exercises, adapt this introduction to what you actually did:

> “SupportDesk is an AI-assisted IT-support lab I used to practise ticket triage and troubleshooting. It combines a ticket workspace, structured investigations and a read-only Windows diagnostic script. I personally [describe your actual exercises, results and change]. One issue I investigated was a stale edit: the API returned a conflict instead of overwriting another update. I checked the current version, retried the action and verified that the earlier change remained.”

**Why this project?** It connects troubleshooting, documentation, communication and simple automation. Explain which skills you personally practised.

**How would you prioritise a case?** Assess impact, scope and urgency. One person's nonurgent issue differs from an outage blocking many people. The app's priority labels are manual; it has no SLA engine.

**What was the hardest problem?** Choose a real example from your evidence log. The version conflict is a useful candidate if you reproduced and understood it.

**How do you know a fix worked?** Repeat the original failing task and record expected versus actual results. A service running, a port being open or a ticket being marked resolved is insufficient by itself.

**What if the script cannot read a log?** Record the unavailable check, gather other permitted evidence and escalate when needed. No results does not automatically mean no problem.

**Did you write every line?** Answer directly: “The initial implementation was AI-assisted. I can show what I changed and the checks I personally ran.” Explain a specific function and its test.

**Is it production ready?** No. It lacks authentication, authorisation, verified audit identities, production backup procedures and operational hardening. It is a local lab with fictional data.

**What comes next?** For support roles, complete the Windows evidence and improve a knowledge article. For a development/security branch, add authenticated roles and access-control tests before any public deployment.

## 11. Résumé wording — after doing the work

**SupportDesk — IT Support & Diagnostics Lab | Personal project**

- Developed and tested an AI-assisted local support workspace with incident tracking, structured investigations and diagnostic report imports.
- Reproduced API validation and stale-update failures, documented investigation steps and verified expected responses.
- Practised Windows troubleshooting with a read-only PowerShell collector covering disk, memory, services, DNS, TCP connectivity and event metadata.

Use the third bullet only after your own Windows run. Adjust “developed and tested” to match your actual contribution if you have only explored the implementation. Use counts only when your evidence log supports them. Keep this under **Projects**, not employment history.

## 12. Suggested learning sequence

Try six sessions of about 45–90 minutes: launch and explore; read the request flow; complete the API exercise; reproduce the two-tab conflict; run/review Windows diagnostics; make a change and rehearse. Adjust to your pace. This is a schedule for practice, not a promise that one week makes you interview ready.

Your readiness check: can you run it unaided, explain a case end to end, interpret a failure, show your own change and state what remains untested?

## 13. Dashboard and equipment: the new workflow

The app now opens on **Dashboard**. It shows current unresolved and high-priority requests, average resolution time, equipment usage, a daily activity chart, priority/age breakdowns, verification counts and warranty attention. **All requests** opens the original support workspace; **Assets** opens inventory.

The 7/30/90-day selector applies to the activity chart and resolution average. The remaining cards show the current full workspace. Charts use actual stored records, including clearly identified practice data. A dash means there are no recorded resolutions to average. The dashboard refreshes every 30 seconds while visible and has a manual refresh button.

Try this sequence:

1. Open **Assets → Add asset** and register a fictional laptop with a unique tag.
2. Change its status to **In use**, assign a fictional team, and record a warranty date if known.
3. Choose **Create linked request** from the asset details.
4. Investigate and resolve that request, then return to Dashboard to inspect the changed figures.
5. Reopen the request. It returns to the unresolved queue and is excluded from the current-resolution average until resolved again.
6. Search the inventory by its tag and use **Export CSV**. The export includes every matching row, not just the current page.

For an existing request, expand **Linked equipment** to search and select an asset. An asset can have many requests; each request links to one asset. Retiring equipment keeps its support history. The inventory is entered manually and does not discover real devices. A diagnostic alias is not proof that a report came from the linked asset.

## 14. How the dashboard and inventory were built

- `server/schema.sql` adds assets, asset activity, ticket asset references, structured status events and resolution timestamps while preserving earlier records.
- `server/assets.ts` validates inventory, ensures unique tags, detects conflicting edits and exports spreadsheet-safe CSV.
- `server/dashboard.ts` calculates totals across the whole database. It does not count only the 200 tickets shown in the inbox.
- `src/Dashboard.tsx` displays the metrics, chart, inventory distribution and attention lists. Exact daily values are available below the chart.
- `src/AssetManager.tsx` and `src/AssetLink.tsx` provide equipment forms, assignments and ticket relationships.
- `tests/dashboard-assets.test.ts` checks empty data, aggregation beyond 200 tickets, warranty/age boundaries, conflicts, rollback, CSV export and resolution timing.

A resolution timestamp is recorded when status changes to Resolved. Later notes do not move it. The trend counts resolution events, so resolving a reopened ticket creates another event. Known older status events are used during migration; older resolved tickets without reliable timing are excluded from the average. Read `docs/DASHBOARD-AND-ASSETS.md` in the project for the full definitions and walkthrough.

After practising, explain: “I connected support requests to an equipment register and checked how resolving and reopening a ticket changed the operational metrics. I learned why a generic last-updated timestamp is unsuitable for measuring resolution time.” Adapt this to your actual contribution; the implementation remains AI-assisted.

To update your earlier copy, stop the app, back up and retain its `data` folder, replace source files, run `npm.cmd ci` and restart. Use Node.js 24 LTS. The launcher now stops early with a clear message on older versions, including Node 21.

## Primary references

- [Microsoft: Get-CimInstance](https://learn.microsoft.com/en-us/powershell/module/cimcmdlets/get-ciminstance)
- [Microsoft: Resolve-DnsName](https://learn.microsoft.com/en-us/powershell/module/dnsclient/resolve-dnsname)
- [Microsoft: Get-WinEvent](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.diagnostics/get-winevent)
- [Microsoft: execution policies](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_execution_policies)
- [PostgreSQL: transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html)
- [PGlite documentation](https://pglite.dev/docs/)

The code and verification report describe this implementation. References explain its underlying tools; they do not verify the project on your device.
