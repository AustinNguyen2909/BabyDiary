# Progress

Plan: `../docs/mvp_plan.md` (MVP) → `../docs/phase2_plan.md` (next, local + free) → `../docs/phase3_plan.md` (online + premium) · Workflow: `../docs/workflow.md` · Checks: `VALIDATION.md`

Status: ⬜ todo · 🔄 in progress · ✅ done (all validation passed) · ⛔ blocked

## Week 1 — Foundation
| Task | Status | Commit | Notes |
|---|---|---|---|
| W1.1 Test runner + age engine (`src/lib/age.ts`) | ✅ | cd399e6 | 1 round; `node --test`, no Jest |
| W1.2 SQLite DB + migrations (`src/lib/db.ts`) | ✅ | c39b1c3 | runtime verified by W1.3 E2E |
| W1.3 Onboarding + tab shell + redirect | ✅ | b2ea0d1 | 1 rework round; E2E green on Android |

## ▶ Resume here (next session)
**Phase 2 is on branch `phase-2`. Done on the iOS simulator and the Android emulator: M1 (P2.1 to P2.4) and M2 (P2.5 to P2.7) and M3 (P2.8 to P2.10) M4 (P2.11, P2.12) and M5 (P2.13 to P2.16), 2026-12-18. M6 (P2.17) in progress — see "Resume M6" below. Left to check:**
   - How to test reminders: in `runSync` (`src/lib/reminders.ts`), just before the `for (const r of plan)` loop, temporarily set each baby's first reminder to `Date.now() + 40000` (stagger babies by 15 s). Every sync (app start or return) restarts it. Remove before committing. Android: close the app with `run-as com.babydiary.app kill -9 <pid>` (`am kill` left it running). iOS simulator: Maestro cannot see or tap notifications (it can open Notification Center and expand a stack by `point`, but its tap does not open the app); a person must click the reminder.
   - Known limit: Android bundles reminders that arrive together. A tap on the closed bundle only opens the app on the last baby; open the bundle and tap one reminder to go to that baby.
   - [x] Maestro `e2e/export.yaml` and `e2e/settings.yaml` on Android (2026-12-17, Pixel 9 Pro API 35 emulator).
   - [x] iOS simulator (2026-12-17, iPhone 17, iOS 26.5): the same two flows, plus an export with 59 photos + 3 voice notes, every file byte-identical.
   - [x] Progress text ("Preparing n of total") and the "not enough free space" message in vi + ja, in Dawn (2026-12-17). Both fit the button and hint. No-space was triggered with a sparse 1 TB photo file (`truncate -s 1T` via `run-as`), so the disk is not really filled.
   - [x] Real phones: `npm run e2e:device` (2026-12-20, S22 5/6, app lock on the emulator). [ ] Still open: a large export (3,000 photos) on an older Android. Note the time: the emulator took 2 to 3.5 min for 330 to 700 MB.
   - [x] Reviewer pass on the `running` guard (2026-12-17): guard correct; 1 real major fixed: a second tap that joined the running export lost its progress callback, so the button stayed on "Preparing your export…". Now the latest caller gets progress; seen on the emulator with 1,000 photos.
   - Tips: Maestro cannot tap while an export runs ("could not get idle state"); use `adb shell input` and `screencap`. A Maestro `takeScreenshot` right after tapping Export only shows the first busy text. If another project holds port 8081, see the 8082 notes in `VALIDATION.md`. To fill the app with photos on a debug build, pipe a tar into `adb shell "run-as com.babydiary.app tar -xf -"`.
   - [x] Backups over 4 GB or 65,535 files (2026-12-17): the export was always valid (fflate writes ZIP64); only restore rejected it. Restore now reads ZIP64. Checked with a real 4.7 GB file in Node, then on the iOS simulator: exported, app wiped, restored, all 59 photos identical. Dev build on a Mac: export about 8 to 9 min, restore 6 min, memory peak 720 MB / 590 MB with 76 MB photos. Not run on Android.
   - [x] Restore on real phones through the system file picker, both ways Android ↔ iPhone (2026-12-20). [ ] Still open: large restore (3,000 photos), time and memory not measured.
   - [x] iOS reminders on a real iPhone (2026-12-20): delivered, text right, tap opens the baby (test build with the 40 s trick, normal build reinstalled after).
   - [x] iOS share sheet tap-through: not seen on a real iPhone (2026-12-20); simulator only.
   - [x] A restore clears the composer draft (its files are referenced by no row); checked by `e2e/restore.yaml`.
   - [ ] Bug, older than P2.6: with the phone in light mode and the app set to Dark (Dusk), the iOS status bar text turns dark on dark in Settings and stays so on Home (seen on the simulator 2026-12-17).
   - Slow Android emulator (Mac swapping): flows time out or miss taps, and the dev build can reload itself after "Cannot connect to Expo CLI" (look for `getOrCreateReloadTask` in logcat). Run one flow at a time and shut the iOS simulator down first.
   - iOS tips: in the Files picker tap the file's icon by point, not its text; close the share sheet with a tap above it (`point`) where nothing under it is tappable; a hung Maestro start is fixed by restarting the simulator. Never `await import("react-native")`: it throws on iOS.

0. **Design + i18n leftovers (POL1 committed 2026-12-15):**
   - (done 2026-12-21) App icon, Android adaptive + monochrome icon, splash and favicon: baby on a notebook (Gemini, watermark and green key removed). Seen on the S22 launcher (squircle), splash in Dusk + Dawn, and on the iPhone. Not seen: Android themed icon, iOS dark/tinted icon styles checked by the owner only.
   - Not yet checked: iOS in vi/ja (simulator language + translated permission prompts), iOS 500/600 font weights side by side, Dusk on every screen (only Home + Settings seen), es/ko/zh-Hans on device.
   - **Before release:** native-speaker review of all translations, and clinical review of the translated health content in `src/content/i18n/`.
1. Weeks 1–7 done. Next: Week 8 polish + real-device tests (`../docs/mvp_plan.md` build order): app icon/splash artwork, book cover/month-title polish, photo picking + photos in export/PDF on a real device, airplane mode, notification delivery (clock forward), long recordings, 12-month PDF on an older phone.
   Emulator note: this AVD's system photo picker is disabled (`PhotoPickerActivity` in disabledComponents; shell can't enable it), so "Add photos" shows "Couldn't open your photos" there. Test picking on a real device or another AVD image.
2. Real-device E2E (Android): see `e2e/appium/README.md` — release build on the phone, `npm run e2e:appium`, `npm run e2e:device`. Wipes the app's data; moves the clock ≤ ~1 day and restores it.
3. E2E: boot emulator, `CI=1 npx expo run:android` (then restart Metro as `EXPO_PUBLIC_E2E=1 npx expo start --clear` so LogBox toasts don't cover taps; **never `CI=1` on Metro: it turns off file watching, so the app keeps running the JS from Metro's start and E2E tests stale code**), then run `maestro test e2e/<flow>.yaml` one at a time. A cold-booted emulator may show a "System UI isn't responding" dialog — tap Wait before running Maestro. If typed text goes missing, Gboard's "Try out your stylus" popup is eating it: `adb shell settings put secure stylus_handwriting_enabled 0`.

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
| Docs: UI definition of done (design + i18n) | ✅ | 2c8f347 | `../docs/workflow.md`, AGENTS.md, worker.md, review.sh, VALIDATION.md check 7 |
| I18N1 UI in en/vi/es/ja/ko/zh-Hans, device language, English fallback | ✅ code / ⏳ device | ac24edb | 1 rework (ja vaccine "catch up" mistranslated as "retake"). iOS permission strings via `locales/`. |
| I18N2 Localized weeks content + vaccine names | ✅ code / ⏳ device | 745e958 | 1 rework: safe-sleep "loose blankets" narrowed in vi/zh, ja feeding terms. Machine translation: **needs native and clinical review**. |
| CAL1 Category-colored calendar dots + legend | ✅ code / ⏳ device | 5d18ef5 | Review approve; calendar now scrolls. |
| AUD1 Pre-Week-7 audit fixes | ✅ | 1c1735a | 1 rework round. Deleting a vaccine entry now undoes its Log Done. |
| POL1 Font, theme override, motion, haptics, splash | ✅ | 799de2a | 1 rework round. E2E 9/9 both platforms; DS1/I18N/CAL1 seen on Android device. |

## Week 7 — Export + memory book
| Task | Status | Commit | Notes |
|---|---|---|---|
| W7.1 Export ZIP (data.json + photos + audio) | ✅ | 4ca6959 | 1 rework (unawaited write shared an empty zip). Zip built in memory (`shortcut:` comment): fine for hundreds of photos. |
| W7.2 PDF memory book | ✅ | da1b704 | 1 rework. One book per year of life. **Polish in Week 8:** month 0 title reads "0 months"; cover text small; photos in the PDF only checked by unit tests. |

## Week 8
| Task | Status | Commit | Notes |
|---|---|---|---|
| W8.1 PDF book polish (month 0 "First month", larger cover text) | ✅ code / ⏳ device | 2dcb65a | Review approve, 0 rounds. Non-English "First month" translations need native review. |
| W8.2 App icon + splash artwork | ✅ code / ⏳ device | 3f41816 | Rendered from SVG via headless Chrome. 1 review finding rejected (monochrome alpha verified). Needs native rebuild to show. |
| W8.3 Real-device tests + E2E | ✅ Android device / ⏳ iPhone + older phone | | Appium suite `e2e/appium/` 4/4 on Galaxy S22 (Android 15, release build): reminder delivered after a clock jump, airplane-mode photo entry + export + book, voice note to the 2-min cap, 12-month book with 12 photos (PDF 4.3 s). Found + fixed: release export crashed on `Appearance.setColorScheme` (web server render). Reminders are inexact alarms (fire up to 1 h after 09:00). Still open: physical iPhone, an older/low-RAM Android for the PDF. |
| LANG1 Country dropdown drives language (VN → Vietnamese, else phone language), live switch | ✅ Android device / ⏳ Maestro + iOS | | Worker + 1 review round: reviewer's major (stuck on Settings after Save: `Stack key` remount keeps the route) was also caught on device and fixed by Planner; 4 minor fixed by Planner (Select overflow, server snapshot, lazy init, Appium tap). Selected option text uses `text`, not `primary` (too faint in Dawn). |
| LANG2 Separate Language picker (device default, English fallback), live switch; country no longer sets language | ✅ Android device / ⏳ iOS | | Planner-implemented + 1 review round (2 major, 1 minor fixed). Supersedes LANG1's country → language rule. |
| LANG3 Country kept (vaccine schedule) with a "why" note; defaults from language (vi→VN, en→phone region US/GB/AU else WHO, others→WHO) until picked | ✅ Android device / ⏳ iOS | | Planner-implemented. A saved country never changes on a language switch. |

## Phase 2 — M1 Protect memories
| Task | Status | Commit | Notes |
|---|---|---|---|
| P2.1 Streaming export | ✅ code / ⏳ E2E | this commit | 1 rework: Android purged the half-written ZIP from the cache and the share sheet still opened, so the ZIP is now checked on disk before sharing. Emulator: 3,000 photos came out byte-identical. Remaining checks are in "Resume here". |
| P2.2a Restore engine (ZIP reader, validation, safe replace) | ✅ | af6e84f | 1 rework: impossible dates in a backup would have crashed Home after the old diary was replaced; uppercase names could make the cleanup delete a restored file. |
| P2.2b Restore screens (onboarding + Settings) | ✅ iOS sim + Android emulator / ⏳ real phones | this commit | 1 rework (double tap on Replace closed the backup mid-restore; restore could run after leaving the screen; old form could overwrite the restored baby). Device test found that a dynamic `react-native` import throws on iOS; the same bug had kept iOS vaccine reminders off since W3.3 (fixed in 36396e6). es/ko/zh-Hans not seen on a device; translations need native review. |
| P2.2c Restore reads ZIP64 (over 4 GB / 65,535 files) | ✅ | 15d0d61 | No rework. |
| P2.3 Backup reminder | ✅ iOS sim + Android emulator / ⏳ real phones | this commit | 1 rework, by Planner: closing the share sheet could start a read before the export date was saved, so the card came back. es/ko/zh-Hans not seen on a device; translations need native review. |
| P2.4 Draft auto-save | ✅ iOS sim + Android emulator / ⏳ real phones | this commit | 2 reworks, all races between a closing composer and the next one: a just-stored photo could be deleted, a discarded draft could come back. Now a new composer waits for the old one. Swipe and Android Back keep the draft (before: deleted everything). es/ko/zh-Hans not seen on a device; Korean "Discard" (삭제) reads like "delete": ask the native reviewer. |

## Phase 2 — M2 More than one baby
| Task | Status | Commit | Notes |
|---|---|---|---|
| P2.5 Schema v2 + data layer | ✅ iOS sim + Android emulator / ⏳ real phones | this commit | No rework. Also dropped the old `entry_date` index (the new `(baby_id, date)` one replaces it). Kept global on purpose: `getEntry`/`deleteEntry` (entry id), `countEntries`, backup reminder, draft file check. Every restore gives the baby a new id. |
| P2.6a Baby list, switcher, add a baby, per-baby settings, draft owner | ✅ iOS sim + Android emulator / ⏳ real phones | 8876df0 | 1 rework (Planner): discarding a continued edit of the other baby's entry moved the composer to the active baby; the saved entry's `baby_id` now decides. Reviewer's "sync reminders on switch" rejected: P2.7 schedules all babies together. A new baby copies country and leaps from the active one. |
| P2.6b Delete a baby | ✅ iOS sim + Android emulator / ⏳ real phones | da00344 | No rework; 3 minor fixed by Planner. Button says "Delete {name}'s diary", not "Delete {name}". Export first still makes a one-baby ZIP until P2.7. |
| P2.6c "Also save for <name>" (twins) | ✅ iOS sim + Android emulator / ⏳ real phones | 81b7fde | 1 rework (Planner): a failed copy or save could leave orphaned photo copies; names are now listed before the files exist and one `finally` removes them unless the save committed. The switches are not kept in a draft. Not offered for Log done (vaccines). |
| P2.7a Export v2 + restore of all babies | ✅ iOS sim + Android emulator / ⏳ real phones | 4717a1c | Old (v1) backups still restore. Declined: refusing a backup whose vaccine record points to another baby's entry (the app never writes one; losing an only backup is worse). |
| P2.7b Reminders for every baby, tap opens that baby | ✅ iOS sim + Android emulator / ⏳ real phones | 7e00844 | No rework; 2 minors fixed by Planner. At most 60 reminders are scheduled, nearest first (iOS keeps 64). See "Resume here". |

## Phase 2 — M3 Reasons to open the app
| Task | Status | Commit | Notes |
|---|---|---|---|
| P2.8 On this day + month-birthday | ✅ iOS sim + Android emulator / ⏳ real phones | f9afe26 | No rework; review approve, 2 minors fixed by Planner (Dusk photo dimming, milestone name when there is no note). Planner added `key={baby.id}` so a switch never shows the other baby's memory. A look-back date clamped to a shorter month is skipped (no repeat on Mar 29/30/31). Photo in the card not seen on device. |
| P2.9 Search | ✅ iOS sim + Android emulator / ⏳ real phones | 375f643 | 1 rework: accent folding left text decomposed, so Korean "이" matched "일" and Japanese "か" matched "が" (now NFD → strip marks → NFC); first photo by one `ROW_NUMBER()` join (no index on `photo.entry_id`); badge wrap; ja/ko wording. Re-review's only finding (raw regex characters) was fixed by Planner after its diff was taken. Photo thumbs not seen with real files. |
| P2.10 Milestone timeline ("Firsts") | ✅ iOS sim + Android emulator / ⏳ real phones | 53c58d1 | Review: 1 major (four buttons squeezed the Calendar title to two lines; Planner had already moved search + Firsts to the eyebrow row), 2 minor fixed by Planner (timeline line only between first and last dot; type tokens). A custom milestone tag shows as typed (not translated). Photos in rows not seen with real files. |
| P2.11 App lock | ✅ iOS sim + Android emulator / ⏳ real phones | 961d0a3 | `expo-local-authentication` (native rebuild; Face ID text in all six `locales/*.json`). Review: 4 major fixed in 1 rework (Android cover in a Modal above other modals + Back blocked; turning on needs a real success; cover text follows language under React Compiler; limit text not in the red Hint), 1 minor (localized Cancel) fixed. Open minor: iOS VoiceOver may reach content behind the cover. |
| P2.12 Share one memory as an image card | ✅ iOS sim + Android emulator / ⏳ real phones | 34d17f8 | `react-native-view-shot` + `expo-sharing`. Review: 1 blocker rejected (bare iOS tmpfile path: share sheet verified working), 4 major + 3 minor fixed in 1 rework (iOS captureRef size is in points: was 3240x4050, now 1080x1350 on both; footer room; fonts/contrast/shared controls; double-tap guard; missing photo → text-only). Open minors: meta may crowd the footer at very large Dynamic Type; card state not reset if the route param changes in place. |
| P2.13 Health screen + health log | ✅ iOS sim + Android emulator / ⏳ real phones | b694d73 | Schema v3 `health_log`, in export (`healthLog`, optional on restore so older backups still restore), restore validation and delete-baby (cascade). `/health` from Home; temperature (comma or dot, 30–45 °C typo check worded "Please check this number"), symptom, medicine (free text), doctor visit (note only). Day detail: one line opens that day, with an "All days" chip. Review: 2 major fixed in 1 rework (symptom used the warning icon; day line did not open that day). Planner fixes: double-tap save guard; same-minute items newest-added first. `react-native-svg` added ahead for P2.15 (ec7eb3b, native rebuild done on both). |
| P2.14 First foods | ✅ iOS sim + Android emulator / ⏳ real phones | 24d8903 | Schema v4 `food`, in export/restore (optional key)/delete-baby. "First foods" section on /health: add, rows oldest first, plain "Had a reaction" text, reaction filter. Review approved (1 minor spacing, fixed). Planner fix found on iOS: the keyboard hid Save in every form (compose, add-baby, onboarding, log-vaccine, health, food) with no way to scroll; added `automaticallyAdjustKeyboardInsets`. Note: /health is one long scroll; revisit layout when growth is added. |
| P2.15 Growth log | ✅ iOS sim + Android emulator / ⏳ real phones | 8b65068 | Schema v5 `growth` (at least one value), in export/restore (optional key)/delete-baby. /health now has Log · Foods · Growth tabs. Growth: kg/cm or lb/in (default imperial only for US region, kv `growth.units`), stored in g/mm; plain svg line chart of the baby's own points per measure, no reference curves. "Is this right?" alert (Keep it / Change) for values outside weight 0.3–40 kg, length 20–150 cm, head 20–70 cm. Review: 1 major fixed in 1 rework (values rounding to 0 could be saved and would break restore); same-day points drew a vertical line (found on device, fixed). Open minors: points sharing a date among other dates stack at one x; a kept sub-5 g value shows as 0 when edited. |
| P2.16 Doctor summary | ✅ iOS sim + Android emulator / ⏳ real phones | 3924ad1 | Read-only large-text `doctor-summary` from /health ("Show the doctor"): name, age, 7/30/90 days (inclusive), health log as typed, growth in chosen units, foods with a reaction, vaccines given; "Nothing recorded" per empty section. Review approved. Planner fix: a load failure showed "Nothing recorded" (misleading to a doctor); now shows an error line. Open minor: vaccines logged under an earlier country show as "Vaccine" after the country changes. **M5 done.** |
| P2.17 Release (part 1): Maestro flows, privacy wording, store texts, upgrade test | 🟡 emulators done / ⏳ real phones | e760ccf | 8 new Maestro flows (search, firsts, share-card, health, foods, growth, doctor-summary, on-this-day), all passing on iOS sim and Android emulator (on-this-day is Android only: iOS date picker is inline). "Stays on this phone" wording corrected per Decision 3 in 6 languages + permission strings. `../docs/store_listing.md` (EN; other languages TODO; support/privacy URLs TODO). Upgrade test on Android emulator: MVP release (c916d85) filled with diary entry, voice note, milestone, vaccine → Phase 2 release installed over it → all four kept, voice note plays, new screens work. Photos not covered on Android: this emulator image has the system photo picker disabled. Still to do: iOS upgrade test, Appium restore + app lock, real phones, Android ↔ iPhone move. |
| P2.17 Release (part 2): iOS upgrade, Appium restore + app lock | 🟡 emulators done / ⏳ real phones | this commit | **iOS upgrade passed (simulator):** MVP release (c916d85) → Phase 2 release: DB v1→v5, entries / photo / audio / vaccine kept, photo and voice shown. **Appium (Android emulator):** `restore` passes (v2 backup ZIP built with fflate, restored via the file picker; entry, photo and health note back; Home card matched by its accessibility label). `app lock` passed 12-18; on 12-19 it failed only because the Mac was out of memory (app, SystemUI and the system PIN prompt all ANR); `enterPin` now retries a missed PIN. Review: approve after 1 rework; 3 minors fixed (PIN cleared in `after()` only if the test set it; each cleanup step separate; smaller `dumpsys`). |
| P2.17 Release (part 3): Phase 2 on a real Android phone | ✅ Galaxy S22 / ⏳ iPhone | this commit | Upgrade MVP → Phase 2 with a photo passed. Maestro 23/23 and Appium 5/6 (app lock skipped: the phone has its own screen lock). Test-only fixes for One UI: taller keyboard, slow Allow dialog, shade opened by swipe; `pinSet` now set only after `setPin` succeeds, so a phone with its own lock is never sent the test PIN. Search keyboard minor fixed after (results padded by the keyboard height on Android). Full Appium suite + language test also run on the phone; 12-month book's photo pick is flaky when it runs after other tests (2/5), passes alone. |

## Pre-release (`../docs/prerelease_plan.md`)
| Task | Status | Commit | Notes |
|---|---|---|---|
| R1 Accounts (mobile side): Firebase project, Play Console, Android upload key | ✅ / ⏳ Apple Developer | this commit | Firebase project `colly-baby-journal`, iOS + Android apps; `GoogleService-Info.plist` and `google-services.json` in `mobile/` (git-ignored, wired via `googleServicesFile`). Upload key `credentials/release.keystore` (git-ignored, back it up) used by release builds through `plugins/withReleaseSigning.js`; upload + debug SHA-1 added to Firebase. Play Console done. Left: Apple Developer account; EAS builds need the keystore and Firebase files as EAS credentials/secrets |
| R4.1 Help & feedback: form, offline outbox (schema v6), screenshot, "Your reports" codes | ✅ Android emulator / ⏳ iOS, real phones | this commit | Settings → Report a problem / Suggest a feature → `/feedback`. Outbox flushes on start, foreground and submit (serialized queue); back-off 1 m → 6 h; 4xx final, 429/5xx retried; screenshot PUT within 1 h. New native deps `expo-device` (model name only, never device name) and `expo-application` (build). API base URL `EXPO_PUBLIC_API_URL`, placeholder until the R1 deploy. 1 rework. Crash prompt ("tell us what happened") moved to R5 (needs Crashlytics). |
| R5.1 Firebase setup: Crashlytics, Analytics, Perf, collection off by default | ✅ Android emulator + iOS sim (release) | this commit | RNFB 27.2 + `expo-build-properties` (iOS dynamic frameworks). `firebase.json`: every collection flag false; no ad ID (iOS `withoutAdIdSupport`, Android AD_ID and ACCESS_ADSERVICES_* blocked). `plugins/withGradleMemory.js`: R8 ran out of Metaspace at 512 MB. `feedback.yaml` sends in airplane mode and clears state, so E2E never posts to production (Android only now). **R4 done-when met:** a report saved offline arrived on the live API after reconnect (BD-QURM, then deleted). Emulator DNS breaks after an airplane toggle: relaunch it with `-dns-server 8.8.8.8` |

## Log
- 2026-12-12 — Workflow set up (Planner Opus / Worker Sonnet / Reviewer agy Neon).
- 2026-12-12 — W1.1 done. Fixed pre-existing Expo patch mismatches (6476c61).
- 2026-12-12 — W1.2 committed (runtime check pending). W1.3 approved by Reviewer after 1 rework; E2E blocked on iOS toolchain, switched to Android; paused mid-build.
- 2026-12-13 — W1.3 E2E green on Android (also verifies W1.2 at runtime). W1.2 + W1.3 done.
- 2026-12-13 — Week 1 workflow lessons applied to `../docs/workflow.md` and `worker.md`.
- 2026-12-13 — W2.1 done. iOS root cause found: SDK 58 needs Xcode 26.4+, machine has 26.3.
- 2026-12-13 — W2.2 done; Week 2 complete. Lesson: React Compiler is on — UI that depends on kv-store reads must also hold the value in React state.
- 2026-12-13 — W3.1 + W3.2 done. expo-crypto and expo-notifications added (native rebuild done).
- 2026-12-13 — W3.3 done; Week 3 complete.
- 2026-12-14 — Design system + i18n track: DS1, I18N1, I18N2, CAL1 committed (unit/lint/types green, 70 tests); POL1 in rework; device validation paused for next session.
- 2026-12-15 — POL1 done after 1 rework; native projects regenerated; full E2E green on Android + iOS. Calendar E2E fixed for iOS a11y tree.
- 2026-12-15 — Audit before Week 7; AUD1 fixed 6 findings. Lesson: `CI=1` on Metro disables watching, so E2E silently ran stale JS.
- 2026-12-15 — W7.1 export ZIP done (1 rework).
- 2026-12-15 — W7.2 PDF memory book done (1 rework); Week 7 complete.
- 2026-12-15 — W8.1 + W8.2 done. Device/E2E testing (W8.3) held by user.
- 2026-12-15 — E2E 11/11 on Android after W8.1/W8.2 (book.yaml flaky on a fresh emulator).
- 2026-12-15 — E2E 11/11 on iOS simulator too.
- 2026-12-16 — Real-device Appium suite added (`npm run e2e:appium` + `npm run e2e:device`), 4/4 on Galaxy S22. Release Android build fixed (theme override crashed the web server render during export). Lesson: Appium `terminateApp` force-stops, which cancels all the app's alarms: background with Home instead.
- 2026-12-16 — LANG1: country is a dropdown and picks the language, switched live by remounting the root Stack (`key={lang}`; React Compiler caches `tr()` text). Lesson: that remount keeps the navigation stack, it does not reset to Home.
- 2026-12-16 — LANG2: language is its own picker (onboarding + Settings), separate from country. Default: saved pick, else phone languages, else English. Live switch, saved in kv-store `app:lang`. `npm run e2e:language` 1/1 on device.
- 2026-12-16 — LANG3: Country stays (it picks the vaccine schedule), now defaults from the language and explains why under its label. Note: es/ja/ko/zh-Hans default to "Other", which has no schedule yet (WHO default still unsourced).
- 2026-12-16 — Phase 2 and 3 planned. P2.1 streaming export coded on `phase-2`; remaining E2E left for later. Lessons: a file in the cache folder can vanish while you write it, so check it before sharing; `npx expo install` stripped 25 unrelated lockfile entries, so check the lockfile diff.
- 2026-12-17 — P2.1 E2E on the Android emulator: export + settings flows green, progress and no-space text checked in vi + ja, reviewer pass on the export guard (1 fix: joining caller gets progress). Left: iOS simulator, real phones.
- 2026-12-17 — P2.2 restore done (2 tasks, 1 rework each). iOS: 4 bad backups left the diary untouched, real + MVP-format backups restored with every row and file matching. Android: same through the content:// picker. Found and fixed: iOS vaccine reminders never worked. Lesson: a swallowed error plus an E2E flow that only checks the next screen hid it since Week 3; assert the saved state.
- 2026-12-17 — P2.2c + P2.3 done. Restore now reads backups over 4 GB. Home suggests an export after 10+ new entries and 30+ days; "Not now" hides it 30 days; a restore sets the last export to the backup's own date. Lesson: an `assertNotVisible` passes when another screen covers the page; assert something on the expected screen first.
- 2026-12-17 — P2.4 draft auto-save done; M1 complete. Every file deletion in the composer now first checks that no saved entry uses the file. Lesson: work that outlives a screen (unmount cleanup, a late save) must finish before the next screen reads the same state; patching each race separately did not converge.
- 2026-12-17 — P2.5 schema v2 done. Real v1 diaries upgraded on iOS and Android with every row and file identical; renaming the baby keeps all entries. Lesson: a failed Maestro start leaves its `xcodebuild test-without-building` running, which makes the next run fail too; stop it first.
- 2026-12-17 — P2.6 done in three slices (switcher + add, delete, twins); new flow `e2e/babies.yaml`. Lessons: a saved entry's own `baby_id` must decide whose it is, never the active baby; list a file for cleanup before creating it; on iOS Maestro's `hideKeyboard` can press a button in the middle of the screen, so tap a title instead.
- 2026-12-18 — P2.7b done; M2 complete. iOS: US + UK babies each got their own reminder; a warm tap on Leo from Maya's Home and a cold tap on Maya both opened that baby; no replay on restart. Books for two babies stay apart. Lesson: a hung `simctl` means a stuck simulator; shut it down and boot again.
- 2026-12-18 — P2.8 done (iOS simulator): "On this day" + month-birthday cards on Home, checked with seeded dates in Dawn, Dusk, vi and ja.
- 2026-12-18 — P2.9 Search done (iOS simulator), 1 rework. Lesson: an accent-insensitive match must re-compose to NFC, or Hangul and Japanese voiced kana match too much.
- 2026-12-18 — P2.10 Firsts done; M3 complete on the iOS simulator. Calendar header now has two rows (eyebrow + search/Firsts, month + arrows).
- 2026-12-18 — M3 on the Android emulator: all P2.8–P2.10 checks pass (seeded DB pulled, edited on the Mac, pushed back with `adb push` + `run-as cp`; `adb exec-out` does not pass stdin). Maestro cannot type Korean/Japanese on Android, so those search cases were checked on iOS only. Lesson: with the Mac low on memory the emulator stalls whole app start-up (no DB results, no icons after 40 s); restart it before suspecting a screen.
- 2026-12-18 — P2.11 App lock done on both emulators. Lessons: `expo run:android` leaves the dev client on `10.0.2.2:8081`, which skips `adb reverse` and reaches whatever Metro holds 8081; write `debug_http_host=localhost:8081` into `shared_prefs/com.babydiary.app_preferences.xml` (via `run-as cp`). iOS "Scanning for Expo modules timed out" under memory pressure: just build again. macOS has no `timeout` command. Android PIN for lock tests: `adb shell locksettings set-pin 1234` / `clear --old 1234`; iOS Face ID: `notifyutil -s com.apple.BiometricKit.enrollmentChanged 1` + `-p …enrollmentChanged`, match with `-p com.apple.BiometricKit_Sim.pearl.match`.
- 2026-12-18 — P2.12 Share card done on both emulators; M4 complete. Lesson: `captureRef` `width`/`height` are points on iOS (rendered at screen scale) but pixels on Android.
- 2026-12-18 — P2.13 Health log done on both emulators. Lessons: Maestro `hideKeyboard` fails on the iOS number pad, tap a label instead; a native build running alongside the Android emulator can get the app killed ("app died, no saved state"), so test after builds finish.
- 2026-12-18 — P2.14 First foods done on both emulators. iOS keyboard covered Save on all forms; fixed with `automaticallyAdjustKeyboardInsets`. Maestro: swipe up before tapping Save while the keyboard is open on iOS.
- 2026-12-18 — P2.15 Growth log done on both emulators. Emulators report region US, so units start as lb/in; tests switch to kg/cm first.
- 2026-12-18 — P2.16 Doctor summary done on both emulators. M5 complete.
- 2026-12-18 — P2.17 part 1. Lessons: on Android, tapping a field label to hide the keyboard can open the DateField (same accessible text) — use hideKeyboard there; on iOS, tap confirm-alert buttons with `above: { id: <screen delete button> }`; the iOS share sheet has no Close button, swipe it down. Building two release APKs with both emulators running crashed the Android emulator (package service gone) — build first, then test. `adb -s` in a shell variable does not split in zsh; export ANDROID_SERIAL instead.
- 2026-12-18 — P2.17 part 2 (paused). iOS upgrade passed. Appium app lock passes on the emulator. Disk filled up during the iOS release build (only 1.7 GB free); removed the MVP worktree and its DerivedData (MVP APK kept in the session scratchpad, rebuild from c916d85 if needed).

- 2026-12-19 — P2.17 part 2: Appium restore passes on the emulator. Lessons: a card that is one accessible button exposes its text only as content-desc (match with `byDesc`); a secure system prompt screenshots black, check `dumpsys window displays` focus instead; with Mac swap near full, every emulator key press takes ~3 s and system windows ANR, so free memory before judging a device test.

- 2026-12-19 — Phase 2 on a real Android phone (Galaxy S22): upgrade with photo, Maestro 23/23, Appium 5/6. Lessons: Maestro `launchApp` grants all permissions, so a permission prompt can only be checked from an adb launch; on One UI `hideKeyboard` can act as Back and close a screen; Appium `openNotifications()` did not open the One UI shade, a swipe from the top does.

- 2026-12-19 — iPhone 11 (iOS 26.2), release builds signed with the Personal Team: upgrade MVP → Phase 2 passed (DB v1→v5, 4 entries, photo + voice note byte-identical, shown and playing); reminders turned on from Settings with the system prompt, no crash. **MVP crashes on a real iPhone when "Yes" is tapped for reminders in onboarding** (SIGABRT, native exception in a void TurboModule call): MVP `ensureChannel()` did `await import("react-native")`, which loads PushNotificationIOS and its native module before the permission request. Already fixed in Phase 2 by 36396e6 (the simulator only showed a swallowed JS error). Replayed on the iPhone after a fresh install: onboarding → Yes → Allow reaches Home, `reminders:enabled` saved as 1, no new crash log. Lessons: `com.babydiary.app` is taken on Apple; test builds pass `PRODUCT_BUNDLE_IDENTIFIER=com.babydiary.devtest9z47` on the xcodebuild line, and the store build needs a new ID. Maestro cannot drive a real iPhone; read the app's data with `devicectl device copy from --domain-type appDataContainer` and crash logs with `--domain-type systemCrashLogs`.

- 2026-12-20 — Real phones, HEAD 38add2d. Galaxy S22 (release APK): Maestro 22/22; Appium 5/6: notification, airplane mode, voice note, 12-month book, restore (restore missed the health note once, passed on rerun); app lock not run (`set-pin` fails: the phone has its own screen lock). iPhone 11 (iOS 26.2): owner reported app lock asking only for the passcode, never Face ID, on the 12-19 install. Could not reproduce: the 12-19 build has `NSFaceIDUsageDescription` (Info.plist and all 6 `InfoPlist.strings`); a reinstall over it, a clean install, and MVP (c916d85) → Phase 2 upgrade all showed the Face ID permission prompt, then Face ID. Cause unknown, not in our code; recheck on a fresh install before release. Later the same day: Android ↔ iPhone moves both ways, iOS reminder delivery and tap, share-sheet tap-through (not seen on the iPhone), app lock Appium on the emulator — all passed. MVP onboarding reminders crash on iPhone seen again (known, fixed in Phase 2). Lessons: Appium caches its driver path in `node_modules/.cache/appium/extensions.yaml`; after the move to `mobile/` it pointed at the old root (delete the file to rebuild). The airplane-mode test drops wireless adb: run Appium over USB. A stale wireless session can crash the Appium server mid-run: restart it after switching connection.
### Resume M6 (next session)
1. (done 12-20) `ONLY="app lock"` passed on the Pixel 9 Pro emulator (first try missed Home after the cold-start PIN, second passed).
2. (done 12-19) Restore test, re-review, commit.
3. (done 12-20) Diary moved Android ↔ iPhone both ways: entries, photo, voice note (plays), health note. Not covered: a photo picked on the iPhone going to Android. Before release: on a fresh iPhone install, app lock must show the Face ID permission prompt (if it goes straight to the passcode, check Settings → Face ID & Passcode → Other Apps). Done 12-19/12-20: upgrade MVP → Phase 2 on both phones, Maestro 22/22 and Appium 5/6 on the S22.
4. **Bundle ID**: renamed to `com.app.colly.babyjournal` on both platforms (2026-12-21; `com.babydiary.app` was taken on Apple). Not on the App Store or Google Play; register it in the Apple Developer portal before the first App Store build. Store texts: translate `../docs/store_listing.md` (5 languages), add support and privacy policy URLs, confirm category, age rating and `ITSAppUsesNonExemptEncryption`; native speakers should check the new privacy wording in vi, es, ja, ko, zh-Hans.
5. Since 2026-12-19 the app lives in `` (run every app command there; native folders were regenerated). Before release: reinstall the dev client on both emulators if continuing development (they now have release builds installed); `npx expo run:android|ios` with `RCT_METRO_PORT=8082` for iOS.
