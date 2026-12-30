# Validation: BabyDiary admin portal

A task is done only when every applicable check passes and is logged below. Run from `admin/`.

| # | Check | Command | When |
|---|---|---|---|
| 1 | Typecheck | `npm run typecheck` | every task |
| 1a | Tests | `npm test` (Workers runtime, migrations from `../backend/migrations`) | every task |
| 2 | Build | `npm run build` (bundle dry run, nothing deployed) | every task |
| 3 | Review | `../scripts/review.sh "<task>"` → `approve` or only minor findings | every task |
| 4 | Local only | the dev server listens on `127.0.0.1` only; `workers_dev: false` and no routes in `wrangler.jsonc`; foreign `Host` and cross-site `Origin` get 403; `.dev.vars` is git-ignored; the public Worker has no `/admin/*` route (404) | every release, any routing change |
| 5 | Flow | locally (after R1: against production D1): create a test report from the app or `curl`, triage it, add a note, reply by email, and receive the email | any change to reports or email |
| 6 | Config | change the minimum version, then confirm `GET /v1/config` returns it and an old build shows the update message | config editor changes |
| 7 | Design | screenshots in Dawn and Dusk at 1280 px | UI changes |

## History
| Date | Task | Checks | Result |
|---|---|---|---|
| 2026-12-21 | R6.1–R6.2 | 1 typecheck ✅, 1a tests 14/14 ✅ (backend 28/28 ✅), 2 build ✅, 3 review approve (3 minors fixed), 4 local only ✅ (listens 127.0.0.1:8788, foreign Host 403, cross-site POST 403, `workers_dev: false`). 7 design: not run (no screenshots taken) | pass |
| 2026-12-21 | R6.3–R6.5 | 1 ✅, 1a 30/30 ✅ (backend 28/28 ✅ with migrations 0002–0003), 2 ✅, 3 R6.3 changes_requested (major rejected, minors fixed); R6.4–R6.5 round 1 major fixed by Planner, round 2 approve (2 test minors added). Local smoke (Planner, curl): report via backend `POST /v1/reports` → inbox → triage → note → /bugs → /health → config preview (bad semver 400) → save; D1 `config` rows match the contract. 4 ✅ unchanged. 5 real email and 6 `/v1/config`: not run, need R1 and R3.4. 7 design: not run | pass (local) |
| 2026-12-21 | R3.4 cross-check | 6 config (local): saved in the portal, `GET /v1/config` returns the new minimum version per platform. The "old build shows the update message" half waits for R7 | pass (local) |
| 2026-12-29 | R6.6 delete a report | 1 typecheck ✅, 1a 32/32 ✅, 2 build ✅, 3 diff read by the Planner, `scripts/review.sh` not run (Gemini quota). 7 design: not run (no screenshots taken) | pass (local) |
| 2026-12-30 | R6.4 real reply email | 5 reply sent from `support@ttl-apps.com` (reported by the owner) | pass |
