# Version 0.3.0 — 28 December 2026

- Added a dashboard with workload, activity trends, resolution timing, evidence and warranty metrics.
- Added equipment registration, assignments, condition, status, dates, filtering, pagination and CSV export.
- Linked tickets to equipment and added an asset activity log with version conflict protection.
- Added additive migration and structured status timing; later notes cannot alter time-to-resolution.
- Added guided dashboard exercises and an early Node.js version check for the previously reported Node 21 startup failure.

# Version 0.2.0 — 28 December 2026

- Added investigations and diagnostic-report imports with validation, version checks and transactional activity records.
- Added an additive migration preserving existing tickets.
- Added six IT-support practice articles and a disposable API exercise.
- Added a read-only PowerShell collector with explicitly simulated demo output.
- Added evidence tests and a beginner build/interview guide.
- Kept the shell-independent Windows launcher from 0.1.1.

# Changelog

## 0.1.1 — 2026-12-26

- Fixed startup failing with `spawn cmd.exe ENOENT` by launching both servers directly with the current Node executable.
- Resolve project paths from the launcher file and pass arguments separately, including when folder names contain spaces.
- Added launcher regression checks and a Windows job to the GitHub Actions configuration (not yet executed remotely).

## 0.1.0 — 2026-12-25

- First local full-stack milestone.
- Persistent request workflow, activity history, validation, and stale-update protection.
- Fictional seed data, API integration checks, Windows setup, and beginner lessons.
- Authentication, AI integration, and public deployment remain planned.
