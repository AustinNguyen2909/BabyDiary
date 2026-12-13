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
1. Weeks 1–6 done. Next: Week 7 (PDF memory book, export ZIP incl. audio) from `docs/mvp_plan.md` §8, §12. Export button goes in Settings.
   Emulator note: this AVD's system photo picker is disabled (`PhotoPickerActivity` in disabledComponents; shell can't enable it), so "Add photos" shows "Couldn't open your photos" there. Test picking on a real device or another AVD image.
   Known gap: tab-bar icons render as empty boxes on Android (pre-existing since W1.3).
2. E2E: boot emulator, `CI=1 npx expo run:android` (then restart Metro as `EXPO_PUBLIC_E2E=1 CI=1 npx expo start` so LogBox toasts don't cover taps), then run `maestro test e2e/<flow>.yaml` one at a time. A cold-booted emulator may show a "System UI isn't responding" dialog — tap Wait before running Maestro.

**iOS blocked — needs Xcode 26.4+:** Expo SDK 58 requires Xcode 26.4+ (docs.expo.dev/versions/v58.0.0 support table); this Mac has Xcode 26.3 / Swift 6.2.4, which rejects `expo-modules-jsi` 58.0.24 (`sending 'slot' risks causing data races`, JavaScriptObject.swift:946). No Expo patch will fix it: update Xcode, then `npx expo run:ios` and run `e2e/` on the simulator.

## Week 2 — Home
| Task | Status | Commit | Notes |
|---|---|---|---|
| W2.1 Age pill chronological/adjusted toggle | ✅ | 0f6896b | approve 1st round; 3 minor fixed by Planner |
| W2.2 Week content + phase/leap card + focus cards | ✅ | 332b2e9 | 2 rework rounds: safety copy too soft (incl. "loosen swaddle"), React Compiler kept dismissed card. **Content needs pediatric review before release.** |

## Week 3 — Vaccines
| Task | Status | Commit | Notes |
|---|---|---|---|
| W3.1 Schedules (US/VN/UK/AU) + due/banner/reminder logic | ✅ | e2cb40c | US from CDC notes page; VN/UK/AU from WHO Immunization Data Portal export (country-reported, 2025). "Other" → no schedule (WHO Table 1 blocked to automated fetch). **UK file lacks the new 18-month dose (Jan 2026 change) — add when the source updates. Needs clinical review.** |
| W3.2 Home banner + Log Done | ✅ | ec1e890 | 1 rework round (loading state, modal safe area). Found: after onboarding's Stack.Protected flip the tabs get no focus event — Home loads on mount + focus change via useIsFocused. |
| W3.3 Reminder sync + permission screen | ✅ | 22cef1a | Permission asked as onboarding step 2 (not a route: Stack.Protected focus issue). Settings toggle deferred to Week 6. |

## Week 4 — Composer
| Task | Status | Commit | Notes |
|---|---|---|---|
| W4.1 Photo pipeline + entry DB | ✅ | 8e416ea | 1 rework: unawaited `File.move` (data loss), full-res decode. photos.ts runtime-checked in W4.2. |
| W4.2 Composer + recent memory + edit/delete | ✅ | 84beb58 | 3 review rounds (races, orphan files, retry). Planner dropped picker-dims resize after device check: decode cap alone gives 2000 px. Picker itself untested (emulator picker disabled). |

## Week 5 — Voice notes + calendar
| Task | Status | Commit | Notes |
|---|---|---|---|
| W5.1 Voice notes | ✅ | 15ec0a4 | 2 rework rounds: recorder start/stop now one busy hold. Emulator mic records silence; iOS audio untested (Xcode). |
| W5.2 Calendar grid | ✅ | 7d4dd02 | Month navigation not E2E-tested (test baby born this month; date picker too fragile to drive). |

## Week 6 — Day detail, filters, settings
| Task | Status | Commit | Notes |
|---|---|---|---|
| W6.1 Day detail + calendar filters | ✅ | 17d2b1d | 1 rework round. Day-screen audio playback not E2E-tested. |
| W6.2 Settings + profile edit + reminders toggle | ✅ | (see log) | Permission-denied note not seen on device (emulator already granted). Settings duplicates onboarding's form markup (no shared component yet). |

## Weeks 7–8
⬜ See build order in `docs/mvp_plan.md`.

## Log
- 2026-12-12 — Workflow set up (Planner Opus / Worker Sonnet / Reviewer agy Neon).
- 2026-12-12 — W1.1 done. Fixed pre-existing Expo patch mismatches (6476c61).
- 2026-12-12 — W1.2 committed (runtime check pending). W1.3 approved by Reviewer after 1 rework; E2E blocked on iOS toolchain, switched to Android; paused mid-build.
- 2026-12-13 — W1.3 E2E green on Android (also verifies W1.2 at runtime). W1.2 + W1.3 done.
- 2026-12-13 — Week 1 workflow lessons applied to `docs/workflow.md` and `worker.md`.
- 2026-12-13 — W2.1 done. iOS root cause found: SDK 58 needs Xcode 26.4+, machine has 26.3.
- 2026-12-13 — W2.2 done; Week 2 complete. Lesson: React Compiler is on — UI that depends on kv-store reads must also hold the value in React state.
- 2026-12-13 — W3.1 + W3.2 done. expo-crypto and expo-notifications added (native rebuild done).
- 2026-12-13 — W3.3 done; Week 3 complete.
