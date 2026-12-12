# BabyDiary — MVP Plan & Implementation Notes

Scope = **Phase 1** of `baby_development_diary_app_product_spec_content_guidelines.md` **plus three additions: vaccine reminder notifications, voice notes, and a PDF memory book.** Everything else in `feature_list.md` waits until after MVP.

Stack already in the repo: **Expo SDK 58, Expo Router, expo-image, @expo/ui, Reanimated**. Checked against docs.expo.dev v58.

## Guiding decisions
- **No backend, no account, no cloud.** Everything lives on the device → offline by default, nothing to host.
- **One local database:** `expo-sqlite`. Settings use its built-in `expo-sqlite/kv-store` (no AsyncStorage needed).
- **Photos are files, not DB blobs:** stored in the app's document folder; the DB keeps only the **relative** file name (iOS changes the absolute container path between installs/updates).
- **Content is bundled JSON** in the repo (weeks + vaccine schedules). No CMS for MVP.
- **No state library, no ORM.** Plain SQL + React state. Add later only if pain shows up.

## New packages (all via `npx expo install`)

| Package | Why | Native? |
|---|---|---|
| `expo-sqlite` | Database + key-value settings | yes |
| `expo-file-system` | Save photos, write export files | yes |
| `expo-image-picker` | Pick 1–5 photos | yes |
| `expo-image-manipulator` | Resize/compress photos before saving | yes |
| `expo-localization` | Auto-detect country at onboarding | yes |
| `expo-sharing` | Open OS share sheet for export | yes |
| `@react-native-community/datetimepicker` | Birth date / entry date picker (Expo-supported) | yes |
| `expo-crypto` | `randomUUID()` for entry/photo ids | yes |
| `fflate` | Build the export ZIP (Expo has no built-in zip) | no, pure JS |
| `expo-notifications` | Local vaccine reminders (no push server) | yes |
| `expo-audio` | Record & play voice notes | yes |
| `expo-print` | Render HTML → PDF memory book | yes |

**`app.json` plugin config needed:**
- `expo-audio`: `microphonePermission` text (iOS), `enableBackgroundRecording: false`.
- `expo-notifications`: `enableRemoteNotifications: false` (iOS) — local-only, so no APNs entitlement/push setup.

→ Native modules mean the app needs a **development build** (`npx expo run:ios|android` or `eas build --profile development`), not Expo Go.

---

## Features (MVP)

### 1. Onboarding & baby profile
- **Do:** One screen: name, birth date, optional due date, country, leap toggle. Block future dates. Show "adjusted age" option only if due date differs ≥ 21 days.
- **Uses:** `@react-native-community/datetimepicker`, `expo-localization` (`getLocales()[0].regionCode` → default country).
- **Storage:** `baby` table (single row for MVP).
- **Routing:** if no baby row exists → redirect to `/onboarding`, else `/(tabs)`.

### 2. Age engine (used everywhere)
- **Do:** Pure TS functions: `ageOn(birthDate, date)` → `{weeks, days}` under 12 months, `{months, weeks}` after; adjusted age = same from due date, clamped at 0.
- **Uses:** Nothing third-party — plain `Date` math on local calendar days (no time-of-day, avoid timezone bugs).
- **Test:** Small unit test for edge cases (birthday today, month-end births like Jan 31, leap years, pre-due-date).

### 3. Home "Today"
- **Age pill:** from the age engine; tap toggles chronological/adjusted (remember choice in kv-store).
- **Vaccine banner:** compute due dates = birth date + schedule offset; show if due ≤ 14 days or overdue and not done. Pure logic, no package.
- **Phase/leap card + focus cards:** look up current week in bundled `content/weeks.json`. Dismissed cards → kv-store key `dismissed:<week>:<cardId>`.
- **Recent memory strip:** latest entry from DB, image via `expo-image`.

### 4. Vaccine schedule & "Log Done"
- **Content:** `content/vaccines/US_CDC.json`, `VN_MOH.json`, `WHO_DEFAULT.json`… each item `{id, name, ageWeeks, windowWeeks}`. Fallback to WHO if country has no file.
- **Storage:** `vaccine_record` table: which schedule item was done, on what date, optional note. Logging also creates a calendar entry (category `vaccine`).
- **Reminders:** see §10.

### 5. Quick-Log Composer
- **Do:** Modal route (`/compose?date=YYYY-MM-DD`). Date, note, 1–5 photos, optional voice note (§11), category chip, milestone preset tag.
- **Photos:** `expo-image-picker` (multi-select, limit 5) → `expo-image-manipulator` resize to ~2000px long edge, JPEG ~0.8 → copy into `Paths.document/photos/<uuid>.jpg` with `expo-file-system`. Show picker thumbnails immediately; process in background before save completes.
- **Save:** One SQL transaction writing entry + photo rows. Target < 500 ms (excluding photo compression).
- **Delete:** remove DB rows **and** photo + audio files.

### 6. Calendar & Day detail
- **Grid:** Build in-house (7-column grid of a month, ~one component). Avoids a calendar library and lets us style it freely. Query: one SQL `GROUP BY date` per visible month → dots/thumbnail per day.
- **Filters:** `WHERE category = ?` / `has photo` on the same query.
- **Day detail:** entries for one date + "Maya was X old" from the age engine.
- **Uses:** `expo-image` for thumbnails (has caching), `FlatList` for entry lists.

### 7. Settings & profile edit
- Edit baby fields, leap toggle, country. All screens read from DB/content on focus, so recalculation is automatic.

### 8. Export
- **Do:** Read all tables → `data.json` (+ `entries.csv` optional) → add every photo and voice file → zip with `fflate` (store mode, no re-compression — JPEGs are already compressed) → write to cache folder → `expo-sharing` `shareAsync()`.
- **Limit:** fflate builds the zip in memory. Fine for hundreds of photos; for thousands, move to a streaming/native zip (e.g. `react-native-zip-archive`) later.

### 9. Offline
- Nothing to build: no network calls exist in MVP. Just never add one to a core flow. Notifications, audio and PDF all work offline.

### 10. Vaccine reminder notifications
- **Uses:** `expo-notifications`, **local scheduling only** (`SchedulableTriggerInputTypes.DATE`). No push server, no token, no account.
- **When:** 2 reminders per upcoming vaccine — **7 days before** and **1 day before**, at 9:00 local time. Skip any trigger already in the past.
- **Simple sync rule:** one function `syncVaccineReminders()` = cancel all scheduled → schedule again from current data. Call it on app open, after onboarding, after Log Done, and after birth date/country edits. Idempotent, no bookkeeping table.
- **iOS cap:** iOS keeps only ~64 pending local notifications per app → schedule only the **next ~10 vaccine dates** (≤ 20 notifications); the on-open resync keeps the window rolling.
- **Permission:** ask at the end of onboarding with a short "Remind me before vaccines?" screen (not on cold launch). If declined, the Home banner still works. Settings has an on/off toggle (kv-store).
- **Android:** create a `vaccines` notification channel before asking permission (Android 13 shows the prompt only after a channel exists).
- **Tap action:** open Home (banner shows the Log Done button).
- **Copy rule:** calm wording — "Maya's 4-month vaccines are coming up next week" — no alarm emojis/red.

### 11. Voice notes
- **Uses:** `expo-audio` — `useAudioRecorder(RecordingPresets.HIGH_QUALITY)` to record, `useAudioPlayer` to play.
- **Do:** Hold-to-record or tap-to-start mic button inside the composer. **1 voice note per entry, max 2 minutes** (auto-stop). Show timer + simple play/delete before saving.
- **Storage gotcha:** expo-audio saves to the **cache** folder by default, which the OS may wipe. After stopping, move the file to `Paths.document/audio/<uuid>.m4a` with `expo-file-system` and store only the relative name in DB.
- **Permission:** `AudioModule.requestRecordingPermissionsAsync()` on first mic tap; `setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })` before recording.
- **Calendar:** entries with audio show a small 🎙 icon in day detail; plays inline.

### 12. PDF memory book
- **Uses:** `expo-print` `printToFileAsync({ html })` → `expo-sharing` to save/share (or `Print.printAsync` to print directly).
- **Do:** Settings → "Create memory book" → pick range (e.g. a month range or "First year") → generate.
- **Layout (one HTML template, plain CSS):** cover page (name, birth date, cover photo) → **one page per month**: month title + age, milestones list, up to 4 photos, top notes. Voice notes appear as a "🎙 voice note recorded" line (PDF can't hold audio).
- **iOS gotcha:** the HTML renderer can't load local `file://` images → embed photos as **base64** data URIs. To keep memory sane, first downscale each photo to ~1000 px with `expo-image-manipulator` (`base64: true`) just for the PDF.
- **Limit:** cap at ~4 photos/month (≈50 photos for a year). Show a progress indicator; build months sequentially. Bigger books → generate per-quarter later.
- **Style:** apply the Scrapbook direction from `design_directions.md` (serif titles, polaroid frames) — it's just CSS in the template.

---

## Database (SQLite)

```sql
CREATE TABLE baby (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  birth_date TEXT NOT NULL,   -- 'YYYY-MM-DD'
  due_date TEXT,
  country TEXT NOT NULL,
  show_leaps INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE entry (
  id TEXT PRIMARY KEY,        -- uuid from expo-crypto randomUUID()
  date TEXT NOT NULL,         -- 'YYYY-MM-DD'
  category TEXT NOT NULL,     -- diary | milestone | vaccine | health
  note TEXT,
  milestone_tag TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX entry_date ON entry(date);

CREATE TABLE photo (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,    -- relative to photos folder
  position INTEGER NOT NULL
);

CREATE TABLE audio (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL UNIQUE REFERENCES entry(id) ON DELETE CASCADE, -- 1 per entry
  file_name TEXT NOT NULL,    -- relative to audio folder
  duration_ms INTEGER NOT NULL
);

CREATE TABLE vaccine_record (
  schedule_item_id TEXT PRIMARY KEY,  -- id from vaccines JSON
  done_date TEXT NOT NULL,
  entry_id TEXT REFERENCES entry(id) ON DELETE SET NULL,
  note TEXT
);
```
- Migrations: `PRAGMA user_version` check on app start (pattern shown in expo-sqlite docs). Turn on `PRAGMA foreign_keys = ON`.
- Wrap app with `<SQLiteProvider>` and read the DB with `useSQLiteContext()`.

## Suggested folder layout
```
src/app/
  _layout.tsx            SQLiteProvider + redirect to onboarding
  onboarding.tsx
  (tabs)/_layout.tsx     Home | Calendar
  (tabs)/index.tsx       Home
  (tabs)/calendar.tsx
  day/[date].tsx
  compose.tsx            modal
  settings.tsx
  book.tsx               PDF range picker + generate
src/lib/                 db.ts, age.ts (+ test), vaccines.ts (+ test), reminders.ts,
                         photos.ts, audio.ts, export.ts, book.ts (HTML template)
src/content/             weeks.json, vaccines/*.json
src/components/
```

## Build order (≈ 8 weeks)
1. **Wk 1:** DB + migrations, age engine + test, onboarding, tab shell
2. **Wk 2:** Home: age pill, week content cards, leap card
3. **Wk 3:** Vaccine schedules (2–3 countries), banner, Log Done, **reminder sync + permission screen**
4. **Wk 4:** Composer + photo pipeline, entry edit/delete
5. **Wk 5:** **Voice notes** (record, move to documents, playback), calendar grid
6. **Wk 6:** Filters, day detail, settings
7. **Wk 7:** **PDF memory book** template + generation, export ZIP (incl. audio)
8. **Wk 8:** Polish; test on real devices: airplane mode, notification delivery (set device clock forward), long recordings, 12-month PDF on an older phone

## Not in MVP (and the tool we'd use later)
| Feature | Later tool |
|---|---|
| App lock | `expo-local-authentication` |
| Cloud backup / partner sync | Needs a backend (e.g. Supabase or Firebase) — biggest later decision |
| Grandparent web view | Backend + `web` output already enabled in `app.json` |
| Printed photo book ordering | External print service API |
