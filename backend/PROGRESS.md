# Progress: BabyDiary backend API (draft)

Plan: `../docs/prerelease_plan.md` §3 and step R3. Checks: `VALIDATION.md`. Design: `DESIGN.md`. Overview: `../PROGRESS.md`.

| Task | Status | Commit | Notes |
|---|---|---|---|
| R1 Cloudflare account owned by the project; email sending service chosen | ⏳ | | |
| R3.1 Worker project, D1 migrations, `POST /v1/reports` with validation and tests | ⏳ | | |
| R3.2 Screenshot upload to R2 | ⏳ | | |
| R3.3 Rate limits, Turnstile for the web form, CORS | ⏳ | | |
| R3.4 `GET /v1/config` with edge cache | ⏳ | | |
| ~~R3.5 `/admin/*` behind Access~~ | dropped | | 2026-12-21: admin portal runs locally against D1/R2 |
| R3.6 Owner alert email on a new report | ⏳ | | Replies to users are sent from the local admin portal (R6.4) |

## Log
- 2026-12-19 — Draft created.
