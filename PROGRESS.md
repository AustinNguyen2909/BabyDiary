# Progress: BabyDiary workspace

Each platform keeps its own detailed progress log. This file is the overview; update the row when a platform's status changes.

| Platform | Progress file | Current status (2026-12-29) |
|---|---|---|
| Mobile app | [`mobile/PROGRESS.md`](mobile/PROGRESS.md) | MVP, Phase 2 and pre-release R4, R5 and R7 built. Full iOS run (simulator) and full Android run (Galaxy S22) pass (2026-12-29); R8 big-diary test passes on the S22 and iPhone 11; left: remaining hand checks (Face ID and photo pinch are good), App Store link |
| Backend API | [`backend/PROGRESS.md`](backend/PROGRESS.md) | R3.1–R3.4 done locally (reports, screenshot, limits, CORS, Turnstile, config); Deployed to `babydiary-api.locnguyen3039.workers.dev` (2026-12-24). R3.6 owner alert email deployed too |
| Admin portal | [`admin/PROGRESS.md`](admin/PROGRESS.md) | R6 built locally (inbox, report, bugs, features, email reply, health, config). Runs against production D1/R2 since R1 (2026-12-24); real reply email works (owner, 2026-12-30) |
| Website and blog | [`web/PROGRESS.md`](web/PROGRESS.md) | First release: app page on `ttl-apps.com/apps/colly` (portfolio repo). R2.1 skeleton built; own site, domain and blog moved to Phase 3 (2026-12-24) |

## Plans
`docs/mvp_plan.md` → `docs/phase2_plan.md` → `docs/prerelease_plan.md` (next) → `docs/phase3_plan.md`. Workflow: `docs/workflow.md`.

## Workspace log
- 2026-12-19 — Repo became a workspace: app in `mobile/`; `backend/`, `admin/`, `web/` started as drafts. Design, progress and validation split per platform. Pre-release plan agreed (`docs/prerelease_plan.md`).
- 2026-12-24 — R1 done except the Apple Developer account: Firebase, Cloudflare (D1, R2, Turnstile), Resend (`support@ttl-apps.com`), Play Console, Android upload key.
- 2026-12-24 — R4 done (offline report arrived on the live API). R5.1 Firebase setup done. R5.2 consent prompt paused mid-validation (code in a wip commit, not reviewed); resume notes in `mobile/PROGRESS.md`. Backend R3.6 owner alert email deployed.
- 2026-12-25 — R5.2 consent prompt reviewed, fixed and checked on the Android release build (Firebase collection really toggles). Left for R5.2: iOS sim, ja/vi look. Next: R5.3.
- 2026-12-25 — R5.3 crash prompt done on Android release (Send really uploads; RNFB 27.2 workarounds in `monitoring.ts`). iOS checks for R5.2 + R5.3 blocked: Maestro iOS driver times out with the Android emulator also running (memory). Next: iOS checks, then R5.4.
- 2026-12-26 — R5 done: R5.4 events, traces and error reports checked on Android and iOS, incl. the opt-out crash fix. Next: R7.
- 2026-12-26 — R7.1 config check + force update, R7.2 announcement card and R7.3 rating prompt done. Open: What's new sheet (proposal: move to 1.1, owner decides). Next: R8 big-diary performance test.
- 2026-12-29 — Privacy, terms and support rewritten to match the build (the live page still says "no analytics, no server"): edited in the portfolio repo, **not deployed**; copies with open points in `content/legal/`. Store privacy answers changed from "Data not collected"; store text translated into 5 languages (`content/store/store_listing_i18n.md`, needs native review). App page screenshots retaken in the new four-tab layout (three images and one caption in the portfolio repo, **not committed or deployed**).
- 2026-12-30 — Legal pages: handled in the portfolio repo (owner). `content/` holds everything that needs a pediatric, clinical, legal or native-speaker review; `scripts/review-content.mjs` moves reviewed texts back into the app. `docs/legal/` and the store listings moved there.
