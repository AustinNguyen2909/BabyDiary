# Validation: BabyDiary backend API (draft)

A task is done only when every applicable check passes and is logged below. Run from `backend/`. Commands are drafts until the Worker project exists.

| # | Check | Command | When |
|---|---|---|---|
| 1 | Typecheck | `npx tsc --noEmit` | every task |
| 2 | Unit and Worker tests | `npm test` (Vitest with the Workers pool) | every task |
| 3 | Review | `../scripts/review.sh "<task>"` → `approve` or only minor findings | every task |
| 4 | Migrations | `npx wrangler d1 migrations apply <db> --local` on an empty database and on a copy of the previous one | schema changes |
| 5 | Contract | `npx wrangler dev`, then `curl` each endpoint: a valid report, every invalid field, too large, unknown field, missing Turnstile on web | endpoint changes |
| 6 | Limits | send reports past the limit and get `429` with `Retry-After` | rate limit changes, before release |
| 7 | Admin auth | `/admin/*` without and with a bad Access JWT returns 401/403 | auth changes, every release |
| 8 | Privacy | stored rows hold only the fields in `DESIGN.md` §5; logs print no bodies or emails | every release |
| 9 | Callers | the app (`../mobile`), admin and web still work against the changed API (`../VALIDATION.md`, checks across platforms) | API changes |

## History
| Date | Task | Checks | Result |
|---|---|---|---|
