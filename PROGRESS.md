# Progress

Plan: `docs/mvp_plan.md` · Workflow: `docs/workflow.md` · Checks: `VALIDATION.md`

Status: ⬜ todo · 🔄 in progress · ✅ done (all validation passed) · ⛔ blocked

## Week 1 — Foundation
| Task | Status | Commit | Notes |
|---|---|---|---|
| W1.1 Test runner + age engine (`src/lib/age.ts`) | ✅ | cd399e6 | 1 round; `node --test`, no Jest |
| W1.2 SQLite DB + migrations (`src/lib/db.ts`) | ✅ | c39b1c3 | runtime verified by W1.3 E2E |
| W1.3 Onboarding + tab shell + redirect | ✅ | b2ea0d1 | 1 rework round; E2E green on Android |

## ▶ Resume here (next session)
1. Start Week 2 from the build order in `docs/mvp_plan.md`.
2. E2E: boot emulator, `CI=1 npx expo run:android`, then `maestro test e2e/`. A cold-booted emulator may show a "System UI isn't responding" dialog — tap Wait before running Maestro.

**iOS blocked:** Expo SDK 58 `expo-modules-jsi` 58.0.24 fails on Xcode 26.3 (Swift 6.2 data-race error). Retry `npx expo install --fix` later for an Expo patch.

## Week 2 — Home
| Task | Status | Commit | Notes |
|---|---|---|---|
| W2.1 Age pill chronological/adjusted toggle | ✅ | (see log) | approve 1st round; 3 minor fixed by Planner |
| W2.2 Week content + phase/leap card + focus cards | ⬜ | | |

## Weeks 3–8
⬜ See build order in `docs/mvp_plan.md`.

## Log
- 2026-12-12 — Workflow set up (Planner Opus / Worker Sonnet / Reviewer agy Neon).
- 2026-12-12 — W1.1 done. Fixed pre-existing Expo patch mismatches (6476c61).
- 2026-12-12 — W1.2 committed (runtime check pending). W1.3 approved by Reviewer after 1 rework; E2E blocked on iOS toolchain, switched to Android; paused mid-build.
- 2026-12-13 — W1.3 E2E green on Android (also verifies W1.2 at runtime). W1.2 + W1.3 done.
- 2026-12-13 — Week 1 workflow lessons applied to `docs/workflow.md` and `worker.md`.
- 2026-12-13 — W2.1 done. iOS root cause found: SDK 58 needs Xcode 26.4+, machine has 26.3.
