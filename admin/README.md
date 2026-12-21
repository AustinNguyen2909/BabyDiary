# BabyDiary admin

Admin portal: report inbox, bug list, feature requests (private), email replies, links to Firebase, remote config editor. Runs only on the owner's computer (`npm run dev`), reading and writing the production D1 and R2 through Wrangler remote bindings; never deployed (decision 8 in `../docs/prerelease_plan.md`).

Step R6 in `../docs/prerelease_plan.md`. Design: `DESIGN.md`, progress: `PROGRESS.md`, checks: `VALIDATION.md`.

## Commands (all local)
A small Cloudflare Worker that renders plain HTML pages and forms. It binds the same local D1 as `../backend` (`--persist-to ../backend/.wrangler/state`).
```
npm install
(cd ../backend && npm run db:migrate:local)   # once, and after new migrations
npm run dev        # http://127.0.0.1:8788 (other Host names and cross-site POSTs get 403)
npm test           # Vitest in the Workers runtime, migrations from ../backend/migrations
npm run typecheck
npm run build      # bundle check only (wrangler deploy --dry-run); there is no deploy
npm run types      # regenerate worker-configuration.d.ts after editing wrangler.jsonc
```
Copy `.dev.vars.example` to `.dev.vars` for the email key. After step R1, add `"remote": true` to the D1 binding in `wrangler.jsonc` to use production data.
Built so far: Inbox, report screen with notes, bugs, feature requests, duplicate merge, reply by email (Resend), health links and config editor (R6.1 to R6.5).
