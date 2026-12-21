# Design: BabyDiary admin portal (draft)

> Draft, 2026-12-19. Not built yet (pre-release step R6 in `../docs/prerelease_plan.md`). Used by the owner only, on a computer. Brand tokens from `../mobile/DESIGN.md`; this file covers what an internal tool needs.

## 1. Purpose
Triage problem reports and feature requests, reply to users by email, edit remote config, and jump to Firebase and the store consoles. Fast and plain: tables and forms, no marketing.

## 2. Look
- Same CSS tokens as `../web/DESIGN.md` §2; Dusk or Dawn follows the system.
- Denser than the app: `body` 14/20, `caption` 12/16, table rows 40 px, radius `md` for panels, `pill` for status chips.
- English only. Dates as `2026-12-19 14:05` in the owner's time zone; relative ("3 h ago") in lists.
- Desktop first (≥ 1024 px); readable on a phone for a quick look, no editing needed there.

## 3. Screens
| Screen | Contents |
|---|---|
| Inbox | New and untriaged reports, newest first. Columns: code, kind (problem / feature), title, app version, OS, language, age. Filters: kind, status, version, language, has email. Search on title and body |
| Report | Title, body, steps, screenshot (opens full size), device info, status and priority selectors, internal notes, email thread (sent replies and the user's address, shown masked until clicked), "Reply by email" composer, "Mark duplicate of…" |
| Bugs | Problems grouped by status (new → triaged → planned → in progress → fixed in version / won't do / duplicate), sortable by priority and count |
| Feature requests | Private list; duplicates merged, sorted by how many users asked |
| Health | Links to Crashlytics, Performance, Analytics, Play vitals, App Store Connect; shows nothing copied from them |
| Config | Minimum supported version per platform, "update available" message (six languages), announcement, feature flags. Save asks for confirmation and shows what the app will see |

## 4. Components
Data table (sticky header, keyboard row selection), filter bar, status chip (one token per status: new `--secondary-soft`, planned `--primary-soft`, fixed `--cat-milestone`, won't do `--surface-alt`), detail panel, email composer (plain text, preview before send), confirmation dialog, empty states with one plain line.

## 5. Rules
- Local only: bound to `localhost`, never deployed; access = the owner's Cloudflare login. Secrets (email service key) in `.dev.vars`, never committed.
- A user's email address is shown only on the report screen and is never exported.
- Replies always preview the exact email before sending; sending is logged as a note.
- WCAG 2.2 AA, full keyboard use.

## 6. Open
Plain HTML + small scripts, or the same Astro setup as `web/`, served by a local `wrangler dev` with remote D1/R2 bindings. Decide in R6.
