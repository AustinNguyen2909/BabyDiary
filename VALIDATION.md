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
| 7 | Design + language on device | Screenshots of changed screens in Dusk (dark) and Dawn (light), and with the device set to Vietnamese and to one of ja/ko/zh-Hans: no clipped or overflowing text, no English left | any task with UI changes |
| 8 | Real device | Release build on a phone, `npm run e2e:appium` + `npm run e2e:device` (`e2e/appium/README.md`) | notifications, photos, audio, export/PDF, native changes, before release |

Notes:
- ⚠️ iOS build blocked until Xcode is updated: Expo SDK 58 requires **Xcode 26.4+**; this Mac has 26.3 (Swift 6.2), which fails on `expo-modules-jsi` (JavaScriptObject.swift:946). E2E runs on the Android emulator (`Mobile_Pixel_9_Pro_API_35`) until then.
- Unit tests use Node's built-in runner (`node --test`, TS type-stripping) — no Jest. Test files import with explicit `.ts` extensions.
- E2E flows live in `e2e/*.yaml` (Maestro). Use `clearState: true` for fresh-install flows.
- Dev builds can take ~40 s to show the first screen on the emulator: start each flow with `extendedWaitUntil` (90 s) after `launchApp`. Stop idle Gradle daemons (`cd android && ./gradlew --stop`) before E2E to free memory. If flows start timing out after long sessions, restart the emulator (`adb emu kill`) — it degrades over time.
- Expo Router typed routes: a new route needs `.expo/types/router.d.ts` regenerated (start Metro once) before `tsc` accepts `router.push` to it.
- Run flows one at a time (`for f in e2e/*.yaml`) when the whole folder would exceed 10 min.
- Check scheduled reminders: `adb shell dumpsys alarm | grep -A3 babydiary`.
- Tap tabs by `tabBarButtonTestID` (`tab-home`, `tab-calendar`) in Maestro; tapping the label text is flaky.
- Metro started with `CI=1` does **not** watch files: restart it after code changes before re-running E2E.
- If port 8081 is taken by another project's Metro: start Metro on 8082 and run `adb reverse tcp:8081 tcp:8082` (a `clearState` launch loads JS from the device's 8081). iOS sim: build with `RCT_METRO_PORT=8082 npx expo run:ios --no-bundler` (`--port` and `--no-bundler` can't be combined).
- `book.yaml` can hang at "Preparing month 1 of 1" on a freshly booted emulator (Android froze the print WebView's renderer process in logcat); rerun before treating it as a regression.

## History

| Date | Task | 1 Lint | 2 Types | 3 Unit | 4 Doctor | 5 Review | 6 E2E | Result |
|---|---|---|---|---|---|---|---|---|
| 2026-12-12 | W1.1 age engine | ✅ | ✅ | ✅ 11/11 | ✅ 20/20 (after `expo install --fix`, chore 6476c61) | ✅ approve, 2 minor (1 fixed, 1 accepted) | n/a (no UI) | ✅ done |
| 2026-12-12 | W1.2 SQLite DB + migrations | ✅ | ✅ | ✅ 15/15 | ✅ 20/20 | ✅ approve, 2 minor (1 fixed, 1 deferred) | ✅ via W1.3 E2E (2026-12-13) | ✅ done |
| 2026-12-13 | W1.3 onboarding + tab shell + redirect | ✅ | ✅ | ✅ 15/15 | ✅ 20/20 | ✅ approve after 1 rework | ✅ `e2e/onboarding.yaml` on Android (Pixel 9 Pro API 35) | ✅ done |
| 2026-12-13 | W2.1 age pill toggle | ✅ | ✅ | ✅ 16/16 | n/a | ✅ approve, 3 minor (all fixed by Planner) | ✅ `e2e/` 2/2 on Android | ✅ done |
| 2026-12-13 | W2.2 week content + phase/focus cards | ✅ | ✅ | ✅ 19/19 | n/a | ✅ approve after 2 rework rounds (safety copy; React Compiler stale dismissal) | ✅ `e2e/` 3/3 on Android | ✅ done |
| 2026-12-13 | W3.1 vaccine schedules + logic | ✅ | ✅ | ✅ 24/24 | ✅ 20/20 (after adding expo-crypto/notifications) | ✅ approve after 2 rounds (VN/UK/AU sourcing; prototype-key lookup) | n/a (no UI) | ✅ done |
| 2026-12-13 | W3.2 vaccine banner + Log Done | ✅ | ✅ | ✅ 27/27 | n/a | ✅ approve after 1 rework (+2 minor and a focus bug fixed by Planner) | ✅ `e2e/` 4/4 on Android | ✅ done |
| 2026-12-13 | W3.3 reminders + permission step | ✅ | ✅ | ✅ 30/30 | n/a | ✅ approve, 2 minor fixed by Planner (serialized sync, double-tap) | ✅ `e2e/` 5/5 on Android; alarms verified with `adb shell dumpsys alarm` (7d + 1d at 09:00) | ✅ done |
| 2026-12-13 | W4.1 photo pipeline + entry data layer | ✅ | ✅ | ✅ 37/37 | ✅ 20/20 | ✅ approve after 1 rework (unawaited File.move = data loss; full-res decode) | ⏳ photos.ts verified on device in W4.2 | ✅ code done |
| 2026-12-13 | W4.2 composer + Recent memory + edit/delete | ✅ | ✅ | ✅ 41/41 | n/a | ✅ approve after 3 rounds (Save/Cancel race, orphan files on dismiss, retry after failed save, dismiss mid-save) | ✅ `e2e/` 6/6 on Android; photo store checked on device: 4500x3000 → 2000x1333 in documents/photos, temp file moved | ✅ done |
| 2026-12-13 | W5.1 voice notes | ✅ | ✅ | ✅ 45/45 | ✅ 20/20 | ✅ approve after 2 rework rounds (recorder lifecycle races simplified to one busy hold; 2 minor fixed by Planner) | ✅ `e2e/` 7/7 on Android (onboarding flaked once on tab tap, passed on rerun); stored .m4a checked (11 s AAC); Cancel and back mid-recording leave no files | ✅ done |
| 2026-12-13 | W5.2 calendar month grid | ✅ | ✅ | ✅ 50/50 | n/a | ✅ reviewer's 2 findings fixed by Planner (e2e expected prev to work for a newborn; summary test didn't prove created_at order) | ✅ `e2e/` 8/8 on Android; grid checked visually (Dec 2026 starts Tue, entry dot, muted pre-birth/future) | ✅ done |
| 2026-12-13 | W6.1 day detail + calendar filters | ✅ | ✅ | ✅ 52/52 | n/a | ✅ approve after 1 rework (filter leaked another category's photo, stale audio after edit, no Back on iOS) | ✅ `e2e/` 8/8 on Android (onboarding calendar assert now waits; LogBox hidden via EXPO_PUBLIC_E2E) | ✅ done |
| 2026-12-13 | W6.2 settings + profile edit + reminders toggle | ✅ | ✅ | ✅ 52/52 | n/a | ✅ approve; 2 minor fixed by Planner (sync guard for Save double-tap and toggle-during-save) | ✅ `e2e/` 9/9 on Android; reminders switch verified with `dumpsys alarm` (28 → 0 off, back to 28 on) | ✅ done |
| 2026-12-14 | iOS bring-up (Xcode 26.6) + VoiceOver card labels | ✅ | ✅ | ✅ 52/52 | n/a | n/a (Planner fix) | ✅ `e2e/` 9/9 on iOS simulator (iPhone 17, iOS 26.5) and 9/9 on Android; age-pill skips on iOS | ✅ done |
| 2026-12-15 | POL1 font, theme override, motion, haptics, splash (+ DS1/I18N1/I18N2/CAL1 device check) | ✅ | ✅ | ✅ 70/70 | n/a | ✅ approve after 1 rework (disabled Button opacity, `type.num` font, Chevron under Reduce Motion, haptic after dismiss); 1 minor fixed by Planner (disabled stays static on press) | ✅ `e2e/` 9/9 on Android and iOS sim after prebuild --clean + rebuild. calendar.yaml now matches the day cell's label (iOS hides cell children incl. `cal-has-entry` since CAL1). Android: Dusk/Dawn on Home, Settings theme switch live, vi + ja UI fully translated, tab icons render. Gboard stylus popup ate Maestro input on the emulator: disabled `stylus_handwriting_enabled` | ✅ done |
| 2026-12-15 | AUD1 pre-Week-7 audit fixes (status-bar backdrop, undo Log Done by deleting the entry, foreground refresh, reminder tap → Home, −4 unused deps, one COUNTRIES list) | ✅ | ✅ | ✅ 71/71 | n/a | ✅ approve after 1 rework (`router.navigate` stacked a 2nd tabs → `dismissTo`; deprecated clear API) | ✅ rebuilt both; `e2e/` 9/9 on iOS sim; Android 7/9 then age-pill + compose 4/4 on rerun (Maestro gRPC timeout / relaunch flake). Status bar checked on device. **Earlier runs today used `CI=1` Metro = stale JS; this run used a watching Metro** | ✅ done |
| 2026-12-15 | W7.1 export ZIP (data.json + photos + audio, share sheet) | ✅ | ✅ | ✅ 72/72 | n/a | ✅ approve after 1 rework (unawaited `File.write` = empty zip shared; double-tap guard; sharing-unavailable error; local-day file name; cleanup try/catch); 1 minor fixed by Planner (title weight) | ✅ `e2e/` 10/10 on iOS sim and Android (new `export.yaml`). On Android: pulled the zip via `run-as`, valid data.json, audio byte-identical (md5) to `files/audio`; share-sheet cancel shows no error. Photos in the zip not checked on device (emulator picker disabled; covered by unit test) | ✅ done |
| 2026-12-15 | W7.2 PDF memory book (year chips, Scrapbook HTML → expo-print → share) | ✅ | ✅ | ✅ 77/77 | n/a | ✅ approve after 1 rework (empty year not disabled; sharing-unavailable shown as "empty"; print-color-adjust; temp JPEG cleanup); 2 minor declined (midnight race on "empty" result; SQL-only tests) | ✅ `e2e/` 11/11 on iOS sim and Android (new `book.yaml`). Android PDF pulled and rendered: cover + month page, paper background kept, Noto Serif embedded, voice-note line. Photos in the PDF not checked on device (emulator picker disabled) | ✅ done |
| 2026-12-15 | W8.1 PDF book polish + W8.2 icon/splash | ✅ | ✅ | ✅ 78/78 | ✅ 20/20 | ✅ W8.1 approve; W8.2 1 finding rejected (monochrome alpha verified) | ✅ `e2e/` 11/11 on Android after prebuild --clean + rebuild; `book.yaml` failed twice on a fresh emulator (print WebView hang), then passed 4 runs (2 on W8.1 code). New icon seen in the launcher. iOS sim (iPhone 17, iOS 26.5) 11/11 after prebuild --clean, book.yaml first try | ✅ done |
| 2026-12-16 | W8.3 real-device suite (Appium) + release-build fix | ✅ | ✅ | ✅ 78/78 | ✅ 20/20 | n/a (Planner; test code + 1-line fix) | ✅ `e2e/appium/` 4/4 on Galaxy S22, Android 15, release APK (7.9 min) | ✅ done (Android device) |
| 2026-12-16 | LANG1 country dropdown + live language switch | ✅ | ✅ | ✅ 79/79 | n/a | ✅ after 1 round (1 major, also found on device; 4 minor; all fixed by Planner) | ✅ `e2e/appium/` 4/4 on Galaxy S22 release APK (one run lost a tap to the nav bar after Settings grew; helper now skips elements under it); onboarding EN → VI live with form kept, Settings VN → US back on Home in English, 14 US reminders re-scheduled; dropdown checked in Dusk + Dawn. Maestro flows updated but not run (no emulator this session) | ✅ done (Android device) |
| 2026-12-16 | LANG2 separate Language picker (device default, English fallback, live) | ✅ | ✅ | ✅ 79/79 | n/a | ✅ after 1 round (2 major: stale draft on re-picking the current language, reminders not re-synced on live switch; 1 minor test flake; all fixed by Planner) | ✅ `npm run e2e:language` 1/1 on Galaxy S22 release APK: English default, onboarding EN → VI live with name kept, Settings VI → JA live with unsaved name kept, Save → Home, pick kept after relaunch. Other flows not re-run (user asked for this flow only) | ✅ done (Android device) |
| 2026-12-16 | LANG3 country defaults from language + why-note | ✅ | ✅ | ✅ 80/80 | n/a | ✅ approve, 2 minor fixed by Planner | ✅ `npm run e2e:language` 1/1 on Galaxy S22 release APK: EN → US + note, VI → Việt Nam + note, hand-picked US kept on switch to JA, Settings JA → VI keeps saved country and unsaved name, kept after relaunch | ✅ done (Android device) |
| 2026-12-16 | P2.1 streaming export | ✅ | ✅ | ✅ 80/80 | ✅ 20/20 | ✅ approve after 1 rework (ZIP purged from cache, found on device); 4 minor fixed by Planner. Later `running` guard not reviewed | ⏳ Partial, Android emulator, debug build: 3,000 photos exported, all md5-identical, missing file listed, memory flat ~445 MB; too little space → message before writing; ZIP purged mid-export → message, no share sheet; second tap joins. **Not run:** Maestro flows, iOS, real phones | ⏳ code done, E2E left |
