# Design: BabyDiary backend API (draft)

> Draft, 2026-12-19. Not built yet (pre-release step R3 in `../docs/prerelease_plan.md`). No UI: this file is the API, data and security design.

## 1. Purpose
Receive problem reports and feature requests from the app and the website, store screenshots, serve remote config, and give the admin portal what it needs. Nothing else: the diary never comes here.

## 2. Stack
One Cloudflare Worker (TypeScript), D1 for data, R2 for screenshots. Served on `*.workers.dev` until the domain exists. The admin portal is not served here: it runs on the owner's computer and uses D1/R2 through Wrangler remote bindings. Free plan limits in `../docs/prerelease_plan.md` §3.

## 3. Endpoints (`/v1`)
| Method and path | Caller | Body / answer |
|---|---|---|
| `POST /v1/reports` | app, web | `{ kind: "problem" \| "feature", title ≤ 120, body ≤ 2000, steps? ≤ 2000, email?, device?: { app, build, os, osVersion, model, lang, theme, babies, entries }, installId }` → `201 { id, code }` |
| `PUT /v1/reports/:id/screenshot` | app, web | raw image bytes, `Content-Type` image/jpeg, image/png or image/webp, header `X-Install-Id` = the report's `installId`; ≤ 1 MiB, once per report, within 1 h of creating it → `204`. Metadata (EXIF/GPS, XMP, IPTC, comments) is stripped before storing |
| `GET /v1/config?platform=ios\|android&version=1.2.0` | app | `{ minVersion, updateMessage?: {lang: text}, announcement?: {lang: text}, flags: {} }` (`minVersion` for the asked platform; `updateMessage` and `announcement` left out when empty). `platform` is required; `version` is optional, checked as `x.y.z` and not used: the app compares versions itself. A missing or unreadable `config` row falls back to its default (`minVersion` `1.0.0`, no messages, no flags). `Cache-Control: public, max-age=300`, also cached with the Cache API keyed on the platform only (a no-op on `*.workers.dev`, works on the custom domain). `GET` only, not rate limited |

- Unknown fields are rejected, not ignored. Lengths are counted in characters after trimming.
- `device` holds counts and versions only; any other key is rejected.
- `installId`: a random UUID made on first send and kept on the phone; not linked to a person.

## 4. Errors
JSON `{ error: { code, message } }` with `400 invalid`, `403 forbidden` (a browser `Origin` that is not allowed), `403 turnstile_failed`, `404 not_found` (also for a wrong `X-Install-Id`), `409 conflict` (upload window closed, screenshot already uploaded), `413 too_large`, `429 rate_limited` (with `Retry-After`), `500 internal`. The app treats 4xx (except 429) as final and drops the report from its outbox after telling the user; 429 and 5xx are retried with back-off.

## 5. Data (D1)
```
report(id TEXT PK, code TEXT UNIQUE, kind, title, body, steps, email, device_json, install_id,
       app_version, os, lang, status, priority, fixed_in, duplicate_of, screenshot_key, created_at, updated_at)
report_note(id PK, report_id FK, direction  -- "internal" | "out" | "in", text, created_at)
config(key PK, value_json, updated_at)
rate(key PK, window_start, count)          -- fixed-window counters for POST /v1/reports; window_start in epoch ms; rows older than 1 day are deleted
```
`config` rows (written by the admin portal, R6.5; read by `GET /v1/config`, R3.4), each `value_json`:
`minVersion` `{"ios":"1.0.0","android":"1.0.0"}` · `updateMessage` and `announcement` `{"en":"…","vi":"…","es":"…","ja":"…","ko":"…","zh-Hans":"…"}` (any language may be missing, ≤ 300 chars) · `flags` `{"name": true}`.

Migrations in `migrations/`, applied with `wrangler d1 migrations apply`.

## 6. Security and privacy
- No admin routes on the public Worker. Admin access = the owner's Cloudflare login on their own computer.
- Rate limits on `POST /v1/reports` (fixed windows in D1, since the Workers rate-limit binding only counts 10 s or 60 s): per `installId` 5 per hour and 20 per day, per IP 30 per hour (many phones can share a carrier IP). Over the limit: `429 rate_limited` with `Retry-After` (seconds until the longest exceeded window ends). The IP (`CF-Connecting-IP`) is stored only as SHA-256 of `RATE_SALT` + IP; no IP header, no IP limit. The screenshot PUT is once per report; config is cached, not limited.
- Web form: a `POST /v1/reports` with an `Origin` header must send `X-Turnstile-Token`, checked with Turnstile siteverify (secret `TURNSTILE_SECRET`); failure → `403 turnstile_failed`. App (no `Origin`): no token at first; App Attest / Play Integrity if spam appears.
- CORS: origins in var `ALLOWED_ORIGINS` (comma-separated) may call `/v1/reports` and `/v1/reports/:id/screenshot` from a browser. Preflight answers `POST, PUT` and headers `content-type, x-install-id, x-turnstile-token`; any other `Origin` gets `403 forbidden`; responses expose `Retry-After`. Requests without `Origin` (the app) are not affected.
- Order for `POST /v1/reports`: CORS, validate body, Turnstile (browser only), rate count, insert.
- Retention: reports are deleted by hand in the admin portal ("Delete report"). Automatic deletion (email address 90 days after a report is closed, reports after 2 years without activity) is **planned, not built**, and the privacy policy does not promise it.
- Secrets as Wrangler secrets (Worker) or `admin/.dev.vars` (local portal); never in the repo.

## 7. Email
Owner alerts through the Worker `send_email` binding (Email Sending, `EMAIL`; recipient is the `OWNER_EMAIL` secret, a verified destination; content has no user text or email). Replies to users are sent from the local admin portal through the sending service chosen in R1; each reply stored as a `report_note` with direction `out`.

## 8. Open
Rate limit binding on the free plan; email service.
