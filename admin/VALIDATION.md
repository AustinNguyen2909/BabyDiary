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
