# Validation

A task is **done** only when every applicable check below passes **and** is logged in the history table. The Planner runs the checks itself (does not trust the Worker's report alone).

## How to validate

| # | Check | Command | When |
|---|---|---|---|
| 1 | Lint | `npx expo lint` | every task |
| 2 | Typecheck | `npx tsc --noEmit` | every task |
| 3 | Unit tests | `npm test` | every task (logic in `src/lib/*.test.ts`) |
| 4 | Expo health | `npx expo-doctor` | when packages or `app.json` change |
| 5 | Review | `scripts/review.sh "<task>"` → verdict `approve` (or only minor/rejected findings) | every task |
| 6 | E2E on simulator/emulator | `npx expo run:android` (or `run:ios`) dev build, then `maestro test e2e/` | any task with UI / native changes |

Notes:
- ⚠️ iOS build currently blocked: Expo SDK 58 `expo-modules-jsi` 58.0.24 fails to compile on Xcode 26.3 / Swift 6.2 (`sending 'slot' risks causing data races`, JavaScriptObject.swift:946). E2E runs on the Android emulator (`Mobile_Pixel_9_Pro_API_35`) until an Expo patch lands.
- Unit tests use Node's built-in runner (`node --test`, TS type-stripping) — no Jest. Test files import with explicit `.ts` extensions.
- E2E flows live in `e2e/*.yaml` (Maestro). Use `clearState: true` for fresh-install flows.

## History

| Date | Task | 1 Lint | 2 Types | 3 Unit | 4 Doctor | 5 Review | 6 E2E | Result |
|---|---|---|---|---|---|---|---|---|
| 2026-12-12 | W1.1 age engine | ✅ | ✅ | ✅ 11/11 | ✅ 20/20 (after `expo install --fix`, chore 6476c61) | ✅ approve, 2 minor (1 fixed, 1 accepted) | n/a (no UI) | ✅ done |
| 2026-12-12 | W1.2 SQLite DB + migrations | ✅ | ✅ | ✅ 15/15 | ✅ 20/20 | ✅ approve, 2 minor (1 fixed, 1 deferred) | ✅ via W1.3 E2E (2026-12-13) | ✅ done |
| 2026-12-13 | W1.3 onboarding + tab shell + redirect | ✅ | ✅ | ✅ 15/15 | ✅ 20/20 | ✅ approve after 1 rework | ✅ `e2e/onboarding.yaml` on Android (Pixel 9 Pro API 35) | ✅ done |
