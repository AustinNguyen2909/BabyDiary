# Progress: BabyDiary admin portal

Plan: `../docs/prerelease_plan.md` §3 and step R6. Checks: `VALIDATION.md`. Design: `DESIGN.md`. Overview: `../PROGRESS.md`.

| Task | Status | Commit | Notes |
|---|---|---|---|
| R6.1 Project setup, tokens, local `wrangler dev` with remote D1/R2 bindings | ✅ local | 2aa3b6a | Local Worker + plain HTML on 127.0.0.1:8788, binds backend's local D1. Host and Origin guards (403), CSP. `"remote": true` added after R1 |
| R6.2 Inbox and report screen, status and notes | ✅ local | 2aa3b6a | Review approve, 3 minors fixed by Planner (bad form data → 400, device JSON guard, README). New column `report.fixed_in` (backend migration 0002). Screenshot display waits for R3.2 |
| R6.3 Bugs and private feature request lists, duplicate merge | ✅ local | e84f1e5, dcf1684 | Review: 1 major rejected (claimed TS7053; typecheck passes), 3 minors fixed by Planner (open bugs first under the 500-row limit, index on `duplicate_of` = backend migration 0003, visible active sort link) |
| R6.4 Reply by email | ✅ local | 5c7e14d | Resend HTTP API, preview before send, address read from D1, idempotency key (also the note id). Review round 1: 1 major fixed by Planner (a failed note save after a sent email no longer says "not sent"). Real send works (owner, 2026-12-30) |
| R6.5 Health links and config editor | ✅ local | 5c7e14d | Config rows contract in `../backend/DESIGN.md` §5; `GET /v1/config` (R3.4) must read it. `FIREBASE_PROJECT` var set in R1 |
| R6.6 Delete a report (code typed to confirm) | ✅ local | | The privacy policy promises deletion on request. Row, notes and screenshot go; duplicates return to the inbox as new. `npm test` 32/32 and typecheck pass (2026-12-29); diff read by the Planner, `scripts/review.sh` not run (Gemini quota) |

## Log
- 2026-12-19 — Draft created.
- 2026-12-21 — Decided with the owner: local Worker + HTML (no framework), replies through Resend (built now, tested after R1). R6.1–R6.2 done locally.
- 2026-12-21 — R6.3–R6.5 done locally. Left for after R1: `"remote": true` on the D1 binding, `FIREBASE_PROJECT`, `.dev.vars` with the Resend key, and checks 5 (real reply email) and 6 (`/v1/config` after R3.4). Screenshot display added with R3.2 (see `../backend/PROGRESS.md`).
- 2026-12-24 — R1: `"remote": true` on D1 and R2 (the portal now reads and writes production), `FIREBASE_PROJECT=colly-baby-journal`, `FROM_EMAIL=support@ttl-apps.com` in `.dev.vars`. Check 5 (real reply email) still to run once a real report exists.
- 2026-12-30 — Check 5: the owner sent a real reply email from the portal, from `support@ttl-apps.com`.
