# Progress: BabyDiary admin portal

Plan: `../docs/prerelease_plan.md` §3 and step R6. Checks: `VALIDATION.md`. Design: `DESIGN.md`. Overview: `../PROGRESS.md`.

| Task | Status | Commit | Notes |
|---|---|---|---|
| R6.1 Project setup, tokens, local `wrangler dev` with remote D1/R2 bindings | ✅ local | 2aa3b6a | Local Worker + plain HTML on 127.0.0.1:8788, binds backend's local D1. Host and Origin guards (403), CSP. `"remote": true` added after R1 |
| R6.2 Inbox and report screen, status and notes | ✅ local | 2aa3b6a | Review approve, 3 minors fixed by Planner (bad form data → 400, device JSON guard, README). New column `report.fixed_in` (backend migration 0002). Screenshot display waits for R3.2 |
| R6.3 Bugs and private feature request lists, duplicate merge | ⏳ | | |
| R6.4 Reply by email | ⏳ | | Needs the email sending service chosen in R1 |
| R6.5 Health links and config editor | ⏳ | | |

## Log
- 2026-12-19 — Draft created.
- 2026-12-21 — Decided with the owner: local Worker + HTML (no framework), replies through Resend (built now, tested after R1). R6.1–R6.2 done locally.
