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
| `GET /v1/config?platform=ios\|android&version=1.2.0` | app | `{ minVersion, updateMessage?: {lang: text}, announcement?: {lang: text}, flags: {} }` (`minVersion` for the asked platform), cached 5 min at the edge |

- Unknown fields are rejected, not ignored. Lengths are counted in characters after trimming.
- `device` holds counts and versions only; any other key is rejected.
- `installId`: a random UUID made on first send and kept on the phone; not linked to a person.

## 4. Errors
JSON `{ error: { code, message } }` with `400 invalid`, `404 not_found` (also for a wrong `X-Install-Id`), `409 conflict` (upload window closed, screenshot already uploaded), `413 too_large`, `429 rate_limited` (with `Retry-After`), `500 internal`. The app treats 4xx (except 429) as final and drops the report from its outbox after telling the user; 429 and 5xx are retried with back-off.

## 5. Data (D1)
```
report(id TEXT PK, code TEXT UNIQUE, kind, title, body, steps, email, device_json, install_id,
       app_version, os, lang, status, priority, fixed_in, duplicate_of, screenshot_key, created_at, updated_at)
report_note(id PK, report_id FK, direction  -- "internal" | "out" | "in", text, created_at)
config(key PK, value_json, updated_at)
rate(key PK, window_start, count)          -- only if the Workers rate limit binding is not on the free plan
```
`config` rows (written by the admin portal, R6.5; read by `GET /v1/config`, R3.4), each `value_json`:
`minVersion` `{"ios":"1.0.0","android":"1.0.0"}` · `updateMessage` and `announcement` `{"en":"…","vi":"…","es":"…","ja":"…","ko":"…","zh-Hans":"…"}` (any language may be missing, ≤ 300 chars) · `flags` `{"name": true}`.

Migrations in `migrations/`, applied with `wrangler d1 migrations apply`.

## 6. Security and privacy
- No admin routes on the public Worker. Admin access = the owner's Cloudflare login on their own computer.
- Rate limits: per `installId` and per IP, e.g. 5 reports per hour and 20 per day; config is cached, not limited.
- Web form: Cloudflare Turnstile token required. App: no token at first; App Attest / Play Integrity if spam appears.
- CORS: only the website's origin may call `POST /v1/reports` from a browser.
- Retention: an email address is deleted 90 days after its report is closed; reports with no activity for 2 years are deleted with their screenshots. Logged in the privacy policy.
- Secrets as Wrangler secrets (Worker) or `admin/.dev.vars` (local portal); never in the repo.

## 7. Email
Owner alerts through the Worker `send_email` binding (verified address). Replies to users are sent from the local admin portal through the sending service chosen in R1; each reply stored as a `report_note` with direction `out`.

## 8. Open
Rate limit binding on the free plan; email service.
