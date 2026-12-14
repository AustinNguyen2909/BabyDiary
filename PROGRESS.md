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
0. **Finish the Design + i18n track first (paused 2026-12-14 at user request):**
   - **POL1 is uncommitted in the working tree.** It adds the font, the theme override, motion, haptics, splash colors, and the tab sceneStyle. Reviewer verdict: `changes_requested`. Send these back to the Worker (rework round 1), then re-review:
     - **major:** disabled Buttons render at full opacity. The `usePressFeedback` animated opacity overrides `s.disabled` (0.45). Pass `disabled` into the hook (`src/components/ui.tsx`).
     - **major:** `type.num` has no `fontFamily: FONT`, so the age pill, banner due, section meta, calendar title and day numbers use the system font. Add it to `type.num` in `src/theme.ts`.
     - **minor:** under Reduce Motion the Chevron never shows the open state. Snap it to 180° instead.
     - **minor:** the Compose haptic fires even after the modal is dismissed mid-save. Gate it on `!unmountedRef.current`.
   - **Native projects are half-regenerated:** `npx expo prebuild --clean` was stopped mid-run. Re-run `npx expo prebuild --clean` and `cd ios && pod install` before building.
   - **Then validate on device**, per VALIDATION.md checks 6 and 7. Emulator `Mobile_Pixel_9_Pro_API_35` and simulator iPhone 17 were booted today.
     - Rebuild iOS and Android: native changes since the last build are the locales, the font plugin, expo-haptics and the splash.
     - Check Dusk and Dawn on every screen, and the Settings theme switch.
     - Set the device to Vietnamese and Japanese. Check for no English left, no clipped text, and that the iOS permission prompts are translated.
     - Check that the Android tab icons now render (Material Symbols via expo-symbols). This should fix the old "empty boxes" gap.
     - Check that iOS 500/600 font weights render. If not, switch to per-weight family names (`PlusJakartaSans-Medium`…).
     - Run the full `e2e/` suite on both platforms, then commit POL1 and log it in VALIDATION.md history.
   - **Before release:** native-speaker review of all translations, and clinical review of the translated health content in `src/content/i18n/`.
1. Weeks 1–6 done. Next: Week 7 (PDF memory book, export ZIP incl. audio) from `docs/mvp_plan.md` §8, §12. Export button goes in Settings.
   Emulator note: this AVD's system photo picker is disabled (`PhotoPickerActivity` in disabledComponents; shell can't enable it), so "Add photos" shows "Couldn't open your photos" there. Test picking on a real device or another AVD image.
   Known gap: tab-bar icons render as empty boxes on Android (pre-existing since W1.3).
2. E2E: boot emulator, `CI=1 npx expo run:android` (then restart Metro as `EXPO_PUBLIC_E2E=1 CI=1 npx expo start` so LogBox toasts don't cover taps), then run `maestro test e2e/<flow>.yaml` one at a time. A cold-booted emulator may show a "System UI isn't responding" dialog — tap Wait before running Maestro.

**iOS works (since 2026-12-14, Xcode 26.6 / Swift 6.3.3):** `npx expo run:ios --device <sim>` builds and runs on iPhone 17 (iOS 26.5); all 9 `e2e/` flows pass (`age-pill` is Android-only and skips on iOS). Needs ~20 GB free disk: the first iOS build failed with ENOSPC. Not yet on a physical iPhone.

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
| W6.2 Settings + profile edit + reminders toggle | ✅ | 67a1ba1 | Permission-denied note not seen on device (emulator already granted). Settings duplicates onboarding's form markup (no shared component yet). |

## Design system + localization (2026-12-14)
| Task | Status | Commit | Notes |
|---|---|---|---|
| DS1 Dusk & Lullaby dual-mode design (theme tokens, `ui.tsx`, all screens, floating tab bar) | ✅ code / ⏳ device | 913c112 | Review approve, 2 minor fixed in CAL1/POL1. Not yet seen on device. |
| Docs: UI definition of done (design + i18n) | ✅ | 2c8f347 | `docs/workflow.md`, AGENTS.md, worker.md, review.sh, VALIDATION.md check 7 |
| I18N1 UI in en/vi/es/ja/ko/zh-Hans, device language, English fallback | ✅ code / ⏳ device | ac24edb | 1 rework (ja vaccine "catch up" mistranslated as "retake"). iOS permission strings via `locales/`. |
| I18N2 Localized weeks content + vaccine names | ✅ code / ⏳ device | 745e958 | 1 rework: safe-sleep "loose blankets" narrowed in vi/zh, ja feeding terms. Machine translation: **needs native and clinical review**. |
| CAL1 Category-colored calendar dots + legend | ✅ code / ⏳ device | 5d18ef5 | Review approve; calendar now scrolls. |
| POL1 Font, theme override, motion, haptics, splash | 🔄 rework | — (uncommitted) | See "Resume here" item 0. |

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
- 2026-12-14 — Design system + i18n track: DS1, I18N1, I18N2, CAL1 committed (unit/lint/types green, 70 tests); POL1 in rework; device validation paused for next session.
