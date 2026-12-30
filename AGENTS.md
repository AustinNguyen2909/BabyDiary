BabyDiary is a multi-platform workspace. Each part is its own project with its own `package.json`, lock file and commands; run commands from inside that folder.

| Folder | What | Stack | Instructions |
|---|---|---|---|
| `mobile/` | The iOS and Android app | Expo SDK 58, React Native, Expo Router, expo-sqlite | `mobile/AGENTS.md` (read before any mobile work) |
| `backend/` | API for feedback reports and remote config | Cloudflare Workers + D1 + R2 | `backend/README.md` (not built yet) |
| `admin/` | Admin portal: reports, bug list, feature requests, health links | Static site on Cloudflare Pages, behind Cloudflare Access | `admin/README.md` (not built yet) |
| `web/` | Public website and blog (SEO), privacy and support pages | Astro on Cloudflare Pages | `web/README.md` (not built yet) |

Each folder has its own `DESIGN.md`, `PROGRESS.md` and `VALIDATION.md` (drafts for the parts not built yet). The root `DESIGN.md`, `PROGRESS.md` and `VALIDATION.md` are overviews that link to them and hold the rules shared by every part.

Shared at the root: `docs/` (product spec, plans), `content/` (legal and store texts, and review files for experts and native speakers; how it links to the app: `content/README.md`), the three overview files, `scripts/` (review), `.claude/` (agents).

Paths in `docs/` plans written before 2026-12-19 (`src/…`, `e2e/…`, `app.json`) are relative to `mobile/`.

## Plans
- Phase 2 (local features, release): `docs/phase2_plan.md`
- Pre-release (feedback, monitoring, admin, website): `docs/prerelease_plan.md`
- UI improvements (in progress): `docs/ui_improve_plan.md`
- Phase 3 (online + premium): `docs/phase3_plan.md`

## Rules for every part
- **Privacy:** no diary content, photos, voice notes, baby details or health data ever leaves the phone through monitoring, feedback or the backend. See section 0 of `docs/prerelease_plan.md`.
- **Design:** follow the folder's `DESIGN.md`; brand tokens come from `mobile/DESIGN.md` ("Dusk & Lullaby": dark and light modes, each in orange, pink or light green; see `DESIGN.md`) and the visual reference `docs/babydiary_dusk_lullaby_design_system_ui_component_kit.html`.
- **Languages:** user-facing text ships in English, Vietnamese, Spanish, Japanese, Korean and Simplified Chinese. The admin portal is English only.
- **Secrets:** never commit keys, tokens or `.dev.vars`; use Wrangler secrets and EAS secrets.

## Team workflow

Feature work follows `docs/workflow.md`: the main session is the **Planner**, the `worker` subagent (Sonnet) implements one task at a time, and `scripts/review.sh` (agy, Gemini Helium High) reviews the diff. The Planner decides accept / rework / escalate and commits.
