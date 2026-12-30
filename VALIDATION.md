# Validation: BabyDiary workspace

A task is **done** only when every applicable check of the platform it touches passes **and** is logged in that platform's history table. The Planner runs the checks itself (see `docs/workflow.md`).

| Platform | Validation file | Main checks |
|---|---|---|
| Mobile app | [`mobile/VALIDATION.md`](mobile/VALIDATION.md) | lint, typecheck, unit tests, review, Maestro, design + language on device, real device |
| Backend API | [`backend/VALIDATION.md`](backend/VALIDATION.md) | typecheck, Worker tests, local D1 migrations, `curl` contract tests, limits, review (draft) |
| Admin portal | [`admin/VALIDATION.md`](admin/VALIDATION.md) | typecheck, build, runs locally only, triage and reply flow, review (draft) |
| Website and blog | [`web/VALIDATION.md`](web/VALIDATION.md) | `astro check`, build, Lighthouse, links, sitemap and hreflang, six languages, review (draft) |

## Checks across platforms
Run these when a task changes how two platforms talk to each other:
1. **API contract:** a change to a `backend/` endpoint is checked against its callers in `mobile/`, `admin/` and `web/` in the same task.
2. **Privacy:** no request from the app carries diary text, photos, voice notes, baby names or dates, or health data. Check the request bodies, not just the code.
3. **Store forms:** if anything new leaves the phone, update `content/store/store_listing.md` and the privacy policy page in `web/` in the same release.
