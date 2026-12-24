# Progress: BabyDiary backend API (draft)

Plan: `../docs/prerelease_plan.md` §3 and step R3. Checks: `VALIDATION.md`. Design: `DESIGN.md`. Overview: `../PROGRESS.md`.

| Task | Status | Commit | Notes |
|---|---|---|---|
| R1 Cloudflare account owned by the project; email sending service chosen | ✅ | this commit | Account, D1 `babydiary` (production migrations applied), R2 bucket `baby-journal`, Turnstile widget, Resend with `support@ttl-apps.com`. Secrets `RATE_SALT` and `TURNSTILE_SECRET` set. Deployed 2026-12-24 to `https://babydiary-api.locnguyen3039.workers.dev` |
| R3.1 Worker project, D1 migrations, `POST /v1/reports` with validation and tests | ✅ local | 688c90f | No rework. Planner fixed 3 review minors: device counts must be whole numbers (no text can ride in them), body limit 32 KB (a full emoji report is ~17 KB). Device strings capped at 100 chars. Not deployed (needs R1) |
| R3.2 Screenshot upload to R2 | ✅ local | 273aa1f | `PUT /v1/reports/:id/screenshot`, `X-Install-Id` header. Owner decision: server strips image metadata (EXIF/GPS, XMP, IPTC, text chunks) from JPEG, PNG and WebP. Admin portal shows the screenshot. R2 bucket created in R1 |
| R3.3 Rate limits, Turnstile for the web form, CORS | ✅ local | b2f73dd | Owner decisions: all of R3.3 now; install 5/h and 20/day, IP 30/h, D1 fixed windows (`rate` table, migration 0004), IP stored as salted hash. A request already over a limit writes nothing. CORS from `ALLOWED_ORIGINS` (empty until the domain exists, so browsers get 403). Turnstile when an `Origin` is present. Secrets `RATE_SALT`, `TURNSTILE_SECRET` set in R1. Rework round 1 (3 majors) |
| R3.4 `GET /v1/config` with edge cache | ✅ local | 57e613d | Reads the rows the admin portal writes; per-key defaults (`minVersion` 1.0.0) on a missing or broken row. `Cache-Control` 5 min; Cache API only works once on the custom domain. `version` is accepted but unused (the app compares). GET only. Review round 1: 1 major (HEAD body) + 2 minors fixed by Planner |
| ~~R3.5 `/admin/*` behind Access~~ | dropped | | 2026-12-21: admin portal runs locally against D1/R2 |
| R3.6 Owner alert email on a new report | ✅ local | this commit | Email Sending `send_email` binding `EMAIL` (sender `support@ttl-apps.com`), recipient from secret `OWNER_EMAIL`, sent in `waitUntil` after the insert; no user text or email in it. Review approve, 3 minors fixed by Planner (trim secret, blank fields → "unknown", test mocks restored). Deployed 2026-12-24 (version 783d2a20) with `OWNER_EMAIL` set; test report BD-A5PU sent and then deleted from D1. Replies to users are sent from the local admin portal (R6.4) |

## Log
- 2026-12-19 — Draft created.
- 2026-12-21 — R3.1 done locally: wrangler 4, Vitest with `@cloudflare/vitest-plugin` (the old `vitest-pool-workers` package is deprecated). `database_id` in `wrangler.jsonc` is a placeholder until R1.
- 2026-12-21 — R3.2 done locally (worker stopped at its final live check on an expired login; Planner ran the checks and the live check).
- 2026-12-21 — R3.3 done locally. Real Turnstile check needs the site key from R1 and the web form (R2).
- 2026-12-21 — R3.4 done locally; R3 code complete except R3.6 (owner alert email). Admin → API config round trip checked.
- 2026-12-24 — R1 (Cloudflare) done: real `database_id`, bucket renamed to `baby-journal`. Run `npm run db:migrate:local` once: local D1 state is keyed by the new id. Next: first deploy to `*.workers.dev`, then `EXPO_PUBLIC_API_URL` in the app.
- 2026-12-24 — First deploy (version ce2c17fc) from `phase-2` with `wrangler deploy --secrets-file`. Checked: `GET /v1/config` 200, a browser `POST /v1/reports` gets 403 (no `ALLOWED_ORIGINS`). The app now defaults `API_URL` to this URL.
