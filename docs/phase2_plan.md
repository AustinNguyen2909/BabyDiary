# BabyDiary: Phase 2 Plan (local only, free)

Scope: the ten features below. Everything stays on the phone. Online features and the subscription are in `docs/phase3_plan.md`.

**Rules for the whole phase**
- No server, account, network call, analytics or purchase SDK.
- No paywall, price, "Plus" teaser or locked feature. Everything shipped in Phase 2 stays free for good, including after Phase 3.
- The tone rules still apply: no streaks, no guilt, no "below average", no diagnosis and no dosing advice.
- Every UI task follows "Definition of done for UI work" in `docs/workflow.md` (theme tokens, six languages, testIDs, Dusk + Dawn).

Size: **S** = one task, **M** = two or three tasks, **L** = four or more.

## Before starting

Open MVP items that Phase 2 should not bury (`mobile/PROGRESS.md`): a physical iPhone run, the 12-month PDF on an older Android phone, native-speaker review of translations, and clinical review of the weekly content and vaccine schedules. Those reviews cover content the MVP already shows. Phase 2 adds no health content, so it needs no clinical reviewer.

## Build order

The order differs from the feature numbers for two reasons. Restore comes first so users can take a backup before the database changes. Multiple babies comes before the new features so each one is built with `baby_id` once, not reworked later.

| Milestone | Tasks | Feature | Size | Depends on |
|---|---|---|---|---|
| **M1 Protect memories** | P2.1 Streaming export · P2.2 Restore · P2.3 Backup reminder · P2.4 Draft auto-save | 1, 7 | M + S | none |
| **M2 More than one baby** | P2.5 Schema v2 + data layer · P2.6 Switcher, add and delete baby · P2.7 Reminders, export and book per baby | 8 | L | P2.2 |
| **M3 Reasons to open the app** | P2.8 On this day + month-birthday · P2.9 Search · P2.10 Milestone timeline | 3, 4, 6 | S each | M2 |
| **M4 Privacy and sharing** | P2.11 App lock · P2.12 Share image card | 2, 10 | S + M | none (one native rebuild for both) |
| **M5 Health** | P2.13 Health screen + health log · P2.14 First foods · P2.15 Growth log · P2.16 Doctor summary | 9, 5 | M, S, M, S | M2 |
| **M6 Release** | P2.17 Upgrade test, full E2E, store texts | none | M | all |

M1 can ship alone as an update.

---

## M1: Protect memories

### P2.1 Streaming export
- **Why first:** `buildZip` in `src/lib/export.ts` holds every photo in memory (it carries a `shortcut:` comment saying so). After a few years of photos the export could run out of memory, and restore is only as good as the file it reads.
- **Do:** Write the ZIP file by file with `Zip` + `ZipDeflate` at `level: 0` from `fflate` (installed) into a `File.open()` handle from `expo-file-system`. Show progress. Do not use `ZipPassThrough`: Java's streaming reader rejects its ZIPs (tested 2026-12-16).
- **Done when:** an export of 3,000 photos completes on the older test phone, and the existing `export.test.ts` assertions still pass.

### P2.2 Restore from export
- **Entry points:** onboarding ("Restore from a backup") and Settings.
- **Pick the file:** `File.pickFileAsync()` from `expo-file-system`. No new package is needed.
- **Behavior:** restore **replaces** everything on the phone; it does not merge. If the phone already has entries, show what will be replaced and offer "Export first".
- **Safe order:**
  1. Read the ZIP's index (central directory) at the end of the file, then unpack one entry at a time into a temporary folder by seeking with a file handle. Check each entry's size and CRC, then `format`, `version` and free space. **Do not use `fflate`'s streaming `Unzip`:** it looks for a byte pattern to find where a file ends, and silently cut a test photo from 300,000 to 1,000 bytes. Must also read MVP exports, which are stored uncompressed.
  2. Accept only file names shaped like ours (`<uuid>.jpg`, `<uuid>.m4a`). This blocks a crafted ZIP from writing outside the folder.
  3. Copy media into `photos/` and `audio/`, remembering which files are new.
  4. Replace all rows in one transaction.
  5. Only then delete media that nothing references. On any failure, delete just the new files; the old diary is untouched.
- **After:** reload the baby, re-sync reminders, and list any files the backup was missing.
- **Versions:** must read version 1 exports (shipped MVP) and the version 2 exports from P2.7. Reject a newer version with "Update the app first".
- **Tests:** export → restore → export gives the same data; corrupt ZIP, bad file name, failure mid-transaction, and restoring a backup onto the phone that made it.

### P2.3 Backup reminder
- One quiet card on Home when there are 10+ new entries **and** 30+ days since the last export. "Not now" hides it for 30 days. No notification, no red badge.
- Store the date in kv-store as `backup:lastExport`. The share sheet does not tell us whether the file was really saved, so the text says "Last export", not "Backed up".

### P2.4 Draft auto-save
- Save the composer's fields to kv-store (`draft:compose`) about 500 ms after a change, plus when the app goes to the background. Store photo and voice **file names**; the files are already in the document folder.
- Reopening the composer brings the draft back with a "Draft restored · Discard" line. Save, Cancel and Discard clear it.
- One slot only, holding either a new entry or an edit (with its entry id). Opening a different entry must not overwrite an unfinished draft: ask first.
- **Watch:** the composer deletes this session's files when it closes unsaved. A restored draft's files must join that list, so Discard removes them and nothing else does.
- A recording in progress when the app is killed is lost; only finished recordings are in the draft.

---

## M2: More than one baby (feature 8)

### P2.5 Schema v2 + data layer
Append one migration to `MIGRATIONS` in `src/lib/schema.ts`:

| Table | Change |
|---|---|
| `baby` | `id` becomes a random text id (needed so two phones never clash in Phase 3). |
| `entry` | `ADD COLUMN baby_id TEXT REFERENCES baby(id) ON DELETE CASCADE`, filled with the current baby. New index on `(baby_id, date)` |
| `vaccine_record` | Rebuilt with primary key `(baby_id, schedule_item_id)` |

**Two data-loss traps, both reproduced against the current schema on 2026-12-16:**
1. `saveBaby` uses `INSERT OR REPLACE`. Once entries reference a baby, **editing the baby's name deletes every entry**. It must become `INSERT … ON CONFLICT(id) DO UPDATE`.
2. Never drop and rebuild the `entry` table. That deletes all `photo` rows, and turning foreign keys off inside the migration's transaction has no effect. Use `ADD COLUMN`.

- Every query in `db.ts`, `book.ts` and `export.ts` takes a `babyId`. Write methods require it, since the new column cannot be `NOT NULL`.
- **Tests:** migrate a filled v1 database and compare row counts and contents; edit a baby and confirm entries survive; two babies never see each other's data.

### P2.6 Switcher, add and delete
- `BabyContext` holds the list plus the active baby (`baby:active` in kv-store). Tap the name on Home to switch; with one baby, nothing looks different.
- Make kv keys per baby: `agePill:adjusted` and `dismissed:<week>:<card>`. Keep reading the old keys for the first baby.
- **Twins:** an entry belongs to one baby. The composer offers "Also save for <name>", which creates a second entry with its own copies of the files. Deleting one never affects the other.
- **Delete a baby:** needs the baby's name typed to confirm, offers an export first, and removes its rows, files and reminders. The last baby cannot be deleted.

### P2.7 Reminders, export and book
- Put the baby id in the reminder id and the name in the text. A tap opens that baby.
- iOS keeps at most 64 pending notifications per app. Today one baby can use 20, so plan all babies together and keep the nearest 60.
- Export version 2 holds all babies. The PDF book stays one baby per book.

---

## M3: Reasons to open the app

### P2.8 On this day + month-birthday (feature 3)
- **On this day:** one Home card at most. Look back 1, 3 and 6 months, then each year; show the oldest match that has a photo, otherwise the oldest match. Only diary and milestone entries: a past sick day should not come back as a memory. No match, no card.
- **Month-birthday:** on each month-day until 24 months, then yearly: "Maya is 5 months today" with "Take this month's photo", which opens the composer.
- Reuse `addMonths` in `book.ts`, which already handles births on the 29th to 31st. Test Jan 31 and Feb 29.

### P2.9 Search (feature 4)
- A search screen opened from Calendar: text box, category chips, and an age picker ("6 months"). A picker avoids parsing typed ages in six languages.
- Load the active baby's notes and filter in JS, ignoring case and accents, so "bà" is found by "ba" and "đ" by "d". Plain SQLite `LIKE` does not ignore Vietnamese accents, and SQLite's default full-text tokenizer does not split Chinese or Japanese into words.
- Milestone tags match in the current app language. Revisit the approach if a diary passes about 10,000 entries.

### P2.10 Milestone timeline (feature 6)
- "Firsts" screen opened from Calendar: every milestone entry by date, with photo, label and age at the time. Tap opens the entry.
- No empty slots for milestones not logged yet; that reads as a checklist of what the baby is missing.

---

## M4: Privacy and sharing

### P2.11 App lock (feature 2)
- **Package:** `expo-local-authentication`, with its `faceIDPermission` text translated in `locales/*.json`.
- Off by default; a switch in Settings, which asks for a successful unlock before turning on or off.
- Lock on cold start and after 60 seconds in the background. The delay stops the photo picker and share sheet from locking the app mid-entry. React to `background` only: the Face ID prompt itself makes the app `inactive`.
- Device passcode is always allowed as a fallback. If the phone no longer has any passcode, open the app: a parent must never lose the diary to this setting.
- The cover must sit above open modals without closing them (on iOS, `FullWindowOverlay` from `react-native-screens`, installed). It also hides content in the iOS app switcher.
- **Limit, to state in the app:** this is a screen lock. It does not encrypt the database or exported ZIPs.

### P2.12 Share one memory as an image card (feature 10)
- **Package:** `react-native-view-shot` (listed in the Expo docs), then the existing `expo-sharing`.
- From day detail: preview a card with photo, short note, name and age. Switches hide the name and the age before sharing.
- Diary and milestone entries only, never vaccine or health. Two layouts: with photo, and text only.

---

## M5: Health

**Purpose:** a record the parent keeps and shows at a doctor's appointment. The app stores and displays what the parent typed. It does not interpret, compare, score, warn or advise. That is why no clinical reviewer is needed; anything that breaks this rule needs one first.

**Where:** one `/health` screen opened from Home, holding vaccines, the health log, foods and growth. The tab bar stays Home · + · Calendar.

New tables, each with `id`, `baby_id … ON DELETE CASCADE` and `note`. Each task adds its table to export, restore and delete-baby.

| Table | Columns |
|---|---|
| `health_log` | `at` (local date and time), `kind` (temperature, symptom, medicine, visit), `temp_c`, `text` |
| `food` | `name`, `first_date`, `reaction` (0/1) |
| `growth` | `date`, `weight_g`, `length_mm`, `head_mm` (each optional, at least one required) |

### P2.13 Health screen + health log (feature 9)
- Add a temperature, symptom, medicine or **doctor visit** in two taps, time set to now and editable.
- A doctor visit is a date and a free note ("what the doctor said"). There is no field for a doctor or clinic name; a parent who wants one can type it in the note.
- Medicine is free text exactly as the parent types it.
- No fever colors, thresholds, advice or dose reminders.
- Day detail shows one line linking to that day's log.

### P2.14 First foods (feature 9)
- Food, date first tried, reaction yes/no, note. Sorted by date, with a "had a reaction" filter.
- No built-in allergen checklist.

### P2.15 Growth log (feature 5)
- Add and edit measurements; kg/cm or lb/in, stored in metric. Plain line chart of the baby's own values, with no reference curve. Ask "Is this right?" for a likely typo (65 kg for 6.5), and let the parent keep it.
- **Package:** `react-native-svg` for the chart.

### P2.16 Doctor summary
- "Show the doctor": one clean, large-text, read-only screen for the last 7, 30 or 90 days, with health log, growth, foods with a reaction, and vaccines done. Facts and dates only.
- Show it on the phone. No PDF or sharing in this phase.

---

## M6: Release
- **Upgrade test on real phones:** install the MVP build, fill it, update to Phase 2, and confirm every entry, photo, recording and vaccine record is there. Do this on Android and iPhone.
- Move a diary between phones in both directions, Android ↔ iPhone.
- Maestro flow for each feature; extend the Appium suite with restore and app lock.
- Update store texts and privacy wording (see decision 3).

## New packages

| Package | For | Native rebuild |
|---|---|---|
| `expo-local-authentication` | App lock | yes |
| `react-native-view-shot` | Image card | yes |
| `react-native-svg` | Growth chart | yes |

## Decisions (agreed 2026-12-16)

| # | Question | Decision |
|---|---|---|
| 1 | Restore: replace or merge? | **Replace.** Merging creates duplicates and conflicts, and Phase 3 sync handles that case |
| 2 | Twins: one shared entry or a copy each? | **A copy each.** Uses more storage, but deleting one can't damage the other |
| 3 | Phone-level backup. Android backs up app data to Google Drive by default, up to 25 MB, and iPhone backups normally include app documents. The app says photos "stay on this phone" | **Keep it on and correct the wording.** It can save a small diary. Over 25 MB Android skips the backup, so it can't replace export |
| 4 | Clinical review for the health features? | **None.** They only record what the parent enters. No doctor's name is asked for |

## Not in Phase 2
**WHO growth curves.** They compare the baby with a reference, which goes beyond a record. Adding them later needs clinical review, the baby's sex, and WHO's permission for commercial use ([CDC copy of the data](https://www.cdc.gov/growthcharts/who-data-files.htm), [WHO copyright policy](https://www.who.int/about/policies/publishing/copyright)).

Content after week 52, a vaccine schedule for "Other" countries, video, letters and time capsule, teeth chart, home-screen widgets, and anything that needs a server.

## Workflow change
First commit of Phase 2: point `docs/workflow.md`, `.claude/agents/worker.md` and `scripts/review.sh` at this file. They currently name `docs/mvp_plan.md` as the source of tasks and design.

## Sources
Expo SDK 58 docs: [FileSystem](https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/), [LocalAuthentication](https://docs.expo.dev/versions/v58.0.0/sdk/local-authentication/), [captureRef](https://docs.expo.dev/versions/v58.0.0/sdk/captureRef/), [SQLite](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/), [allowBackup](https://docs.expo.dev/versions/v58.0.0/config/app/) · [Android Auto Backup](https://developer.android.com/identity/data/autobackup)
