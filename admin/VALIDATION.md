# Validation: BabyDiary admin portal (draft)

A task is done only when every applicable check passes and is logged below. Run from `admin/`. Commands are drafts until the project exists.

| # | Check | Command | When |
|---|---|---|---|
| 1 | Typecheck | `npx tsc --noEmit` | every task |
| 2 | Build | `npm run build` | every task |
| 3 | Review | `../scripts/review.sh "<task>"` → `approve` or only minor findings | every task |
| 4 | Local only | the dev server listens on `localhost` only; nothing in `admin/` is deployed; `.dev.vars` is git-ignored; the public Worker has no `/admin/*` route (404) | every release, any routing change |
| 5 | Flow | on the preview deploy: create a test report from the app or `curl`, triage it, add a note, reply by email, and receive the email | any change to reports or email |
| 6 | Config | change the minimum version, then confirm `GET /v1/config` returns it and an old build shows the update message | config editor changes |
| 7 | Design | screenshots in Dawn and Dusk at 1280 px | UI changes |

## History
| Date | Task | Checks | Result |
|---|---|---|---|
