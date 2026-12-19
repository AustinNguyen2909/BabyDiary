# Design: BabyDiary backend API (draft)

> Draft, 2026-12-19. Not built yet (pre-release step R3 in `../docs/prerelease_plan.md`). No UI: this file is the API, data and security design.

## 1. Purpose
Receive problem reports and feature requests from the app and the website, store screenshots, serve remote config, and give the admin portal what it needs. Nothing else: the diary never comes here.

## 2. Stack
One Cloudflare Worker (TypeScript), D1 for data, R2 for screenshots, Cloudflare Access in front of `/admin/*`. Free plan limits in `../docs/prerelease_plan.md` §3.

## 3. Endpoints (`/v1`)
| Method and path | Caller | Body / answer |
|---|---|---|
| `POST /v1/reports` | app, web | `{ kind: "problem" \| "feature", title ≤ 120, body ≤ 2000, steps? ≤ 2000, email?, device?: { app, build, os, osVersion, model, lang, theme, babies, entries }, installId }` → `201 { id, code }` |
| `PUT /v1/reports/:id/screenshot` | app, web | JPEG/PNG/WebP ≤ 1 MB, once per report, within 1 h of creating it, same `installId` → `204` |
| `GET /v1/config?platform=ios\|android&version=1.2.0` | app | `{ minVersion, updateMessage?: {lang: text}, announcement?, flags: {} }`, cached 5 min at the edge |
| `GET /admin/reports` … | admin | list, filter, read, change status and priority, notes, reply by email, config edit |

- Unknown fields are rejected, not ignored. Lengths are counted in characters after trimming.
- `device` holds counts and versions only; any other key is rejected.
- `installId`: a random UUID made on first send and kept on the phone; not linked to a person.

## 4. Errors
JSON `{ error: { code, message } }` with `400 invalid`, `413 too_large`, `429 rate_limited` (with `Retry-After`), `500 internal`. The app treats 4xx (except 429) as final and drops the report from its outbox after telling the user; 429 and 5xx are retried with back-off.

## 5. Data (D1)
```
report(id TEXT PK, code TEXT UNIQUE, kind, title, body, steps, email, device_json, install_id,
       app_version, os, lang, status, priority, duplicate_of, screenshot_key, created_at, updated_at)
report_note(id PK, report_id FK, direction  -- "internal" | "out" | "in", text, created_at)
config(key PK, value_json, updated_at)
rate(key PK, window_start, count)          -- only if the Workers rate limit binding is not on the free plan
```
Migrations in `migrations/`, applied with `wrangler d1 migrations apply`.

## 6. Security and privacy
- `/admin/*`: verify the Cloudflare Access JWT (`Cf-Access-Jwt-Assertion`) against the team's keys on every request; never trust the header alone.
- Rate limits: per `installId` and per IP, e.g. 5 reports per hour and 20 per day; config is cached, not limited.
- Web form: Cloudflare Turnstile token required. App: no token at first; App Attest / Play Integrity if spam appears.
- CORS: only the website's origin may call `POST /v1/reports` from a browser.
- Retention: an email address is deleted 90 days after its report is closed; reports with no activity for 2 years are deleted with their screenshots. Logged in the privacy policy.
- Secrets (email service key, Access team name) as Wrangler secrets; never in the repo.

## 7. Email
Owner alerts through the Worker `send_email` binding (verified address). Replies to users through the sending service chosen in R1; each reply stored as a `report_note` with direction `out`.

## 8. Open
Rate limit binding on the free plan; email service; whether one Worker also serves the admin portal's static files.
