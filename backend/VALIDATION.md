# Validation: BabyDiary backend API (draft)

A task is done only when every applicable check passes and is logged below. Run from `backend/`. Commands are drafts until the Worker project exists.

| # | Check | Command | When |
|---|---|---|---|
| 1 | Typecheck | `npx tsc --noEmit` | every task |
| 2 | Unit and Worker tests | `npm test` (Vitest with `@cloudflare/vitest-plugin`) | every task |
| 3 | Review | `../scripts/review.sh "<task>"` → `approve` or only minor findings | every task |
| 4 | Migrations | `npx wrangler d1 migrations apply <db> --local` on an empty database and on a copy of the previous one | schema changes |
| 5 | Contract | `npx wrangler dev`, then `curl` each endpoint: a valid report, every invalid field, too large, unknown field, missing Turnstile on web | endpoint changes |
| 6 | Limits | send reports past the limit and get `429` with `Retry-After` | rate limit changes, before release |
| 7 | No admin surface | any `/admin/*` path on the deployed Worker returns 404 | every release |
| 8 | Privacy | stored rows hold only the fields in `DESIGN.md` §5; logs print no bodies or emails | every release |
| 9 | Callers | the app (`../mobile`), admin and web still work against the changed API (`../VALIDATION.md`, checks across platforms) | API changes |

## History
| Date | Task | Checks | Result |
|---|---|---|---|
| 2026-12-21 | R3.1 Worker + `POST /v1/reports` | 1 typecheck, 2 tests 28/28, 3 review approve (3 minor, all fixed), 4 migrations on an empty local DB, 5 `wrangler dev` + `curl` valid/invalid | Pass |
| 2026-12-21 | R3.2 screenshot upload | 1 typecheck, 2 tests (admin 31/31), 3 review: round 1 changes_requested (3 majors: prototype-key content type, JPEG parse stopped at first scan so data after EOI kept its EXIF, admin POST 500), fixed by Planner; round 2 approve, fill-byte minor fixed; tests 43/43, 5 `wrangler dev` + `curl`: PUT 204, second PUT 409, wrong install id 404; stored JPEG has no EXIF, image data kept; admin serves it with `nosniff` | Pass |
| 2026-12-21 | R3.3 limits, CORS, Turnstile | 1 typecheck, 2 tests 64/64, 3 review: round 1 changes_requested (blocked requests still counted, empty Origin passed, clock-dependent test), fixed by worker; round 2 approve (test title fixed; post-batch race path has no own test). 4 migration 0004 on the local DB. 6 live: 5×201 then 429 with `Retry-After`, counters stay at 5 after rejected retries; foreign Origin 403 | Pass |
| 2026-12-21 | R3.4 `GET /v1/config` | 1 typecheck, 2 tests 73/73, 3 review: round 1 changes_requested (HEAD returned a body; cache race in tests; prototype-safe parse), fixed by Planner; round 2 approve (2 minors left: other tests do not wait for the cache fill; non-object message rows fall back without a log line). 5 live: config saved in the admin portal (iOS 1.3.0, Android 1.1.0, message, announcement, flag) is returned exactly by `GET /v1/config` for both platforms. 9 callers: admin writes the same shape (`admin/src/configLogic.ts`); the app reads it in R7 | Pass |
