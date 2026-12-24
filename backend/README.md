# BabyDiary backend

Cloudflare Worker API: `POST /v1/reports`, screenshot upload to R2, `GET /v1/config`, Data in D1. No admin endpoints: the admin portal (`../admin`) runs locally and reads D1/R2 directly (decision 8 in `../docs/prerelease_plan.md`).

Built so far (R3.1, R3.2): `POST /v1/reports`, `PUT /v1/reports/:id/screenshot`, rate limits, Turnstile, CORS (R3.3), `GET /v1/config` (R3.4). Not yet: deploy. Design: `DESIGN.md`, `PROGRESS.md`, `VALIDATION.md`.

## Commands (all local, no Cloudflare account needed)
```
npm install
npm run db:migrate:local   # apply migrations/ to the local D1
npm run dev                # wrangler dev on http://localhost:8787
npm test                   # Vitest in the Workers runtime, migrations applied to a test D1
npm run typecheck
npm run types              # regenerate worker-configuration.d.ts after editing wrangler.jsonc
```
Secrets: copy `.dev.vars.example` to `.dev.vars` (git-ignored) and set `RATE_SALT`; `TURNSTILE_SECRET` defaults to Cloudflare's always-pass test secret. Tests bring their own. Production: `wrangler secret put RATE_SALT` / `TURNSTILE_SECRET` / `OWNER_EMAIL`; set `ALLOWED_ORIGINS` in `wrangler.jsonc`.

Owner alerts: each new report sends a short plain-text email (no user text, no user email) from `support@ttl-apps.com` to `OWNER_EMAIL` through the `EMAIL` Email Sending binding. `OWNER_EMAIL` must be a verified Email Routing destination address (Workers Free sends only to those), and `ttl-apps.com` must be onboarded for Email Sending. Unset secret or missing binding: no alert.
`wrangler.jsonc` has a placeholder `database_id`; step R1 fills it in.
