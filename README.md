# SupportDesk

[![Checks](https://github.com/MohamedManssour/SupportDesk/actions/workflows/ci.yml/badge.svg)](https://github.com/MohamedManssour/SupportDesk/actions/workflows/ci.yml)

A local help desk application for working through support requests, keeping troubleshooting notes and tracking equipment.

The dashboard brings ticket workload and asset information into one place. Each request has an investigation worksheet so the symptom, checks, fix and retest stay with the ticket.

## What it does

- Create, search and update tickets, with priorities, notes and activity history.
- Track assigned equipment, condition, warranty dates and related requests.
- View open workload, ticket age, resolution times and equipment totals.
- Import diagnostic reports collected by a read-only PowerShell script.
- Record troubleshooting steps and export filtered asset lists to CSV.

The sample workspace contains fictional tickets and equipment. Data is saved locally between sessions.

## Run locally

Install [Node.js 24](https://nodejs.org/en/download), then run these commands from the repository folder:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open **http://127.0.0.1:5173** once the server is ready. Leave the terminal open and press Ctrl+C to stop. On macOS or Linux, use `npm` instead of `npm.cmd`.

If PowerShell blocks `npm.ps1`, the `.cmd` commands above avoid that script. For other startup problems, see [Windows setup](docs/WINDOWS-SETUP.md).

## Try the support workflow

1. Open a sample request from **All requests** and review its symptoms.
2. Complete the investigation worksheet and add a diagnostic report from `samples/diagnostic-demo.json`.
3. Link equipment from **Assets**, record the action taken and document a retest.
4. Resolve the request and check how the dashboard changes.

[Dashboard and assets walkthrough](docs/DASHBOARD-AND-ASSETS.md) · [Build walkthrough](docs/BUILD-AND-INTERVIEW-GUIDE.md)

## Under the hood

React and TypeScript provide the interface. Express and Zod handle the API and validation. PGlite stores PostgreSQL data locally without a separate database service. The Windows diagnostic collector is written in PowerShell.

| Folder | Contents |
| --- | --- |
| `src/` | Interface and client-side code |
| `server/` | API, validation and database access |
| `toolkit/` | Diagnostic collector and sample reports |
| `tests/` | API, data and launcher checks |
| `docs/` | Architecture, setup and practice guides |

See the [architecture notes](docs/ARCHITECTURE.md) and [API reference](docs/API.md).

## Checks

```powershell
npm.cmd run check
```

This runs type checking, automated tests and a production build. The collector test needs PowerShell and reports a skip if it is unavailable. The [verification record](docs/VERIFICATION.md) describes the checks completed during development and the remaining Windows checks.

## Scope

This is a personal learning project developed with AI assistance. It runs locally and has no sign-in, staff permissions or cloud integration. Equipment records are entered manually; the app does not discover devices. A saved retest records what the user reported, rather than independently confirming a repair. Use fictional data and keep it off the public internet.

Version 0.3.0. See [changes](CHANGELOG.md) and [planned work](docs/ROADMAP.md).
