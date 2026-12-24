# Real-device E2E (Appium, Android)

Covers the Week 8 checks that need real hardware: notification delivery with the clock moved forward, airplane mode (photo entry, export, memory book), a voice note recorded to its 2-minute cap, a 12-month memory book with a photo per month, restoring a backup (entry, photo, health note) and the app lock. The Maestro flows in `e2e/*.yaml` stay the emulator/simulator suite.

## Run

1. Connect a phone with USB debugging on and the screen unlocked, kept awake (Developer options → Stay awake). Device language **English** (the date picker and notification text are matched in English).
2. Install a **release** build, so no Metro is needed and timings are real:
   `CI=1 npx expo run:android --variant release --device <serial>`
3. `npm run e2e:appium` in one terminal, `npm run e2e:device` in another.
   - One test: `ONLY="12-month" npm run e2e:device`
   - Restore: `ONLY=restore npm run e2e:device`. App lock: `ONLY="app lock" npm run e2e:device` (not `ONLY=lock`: that also matches the notification test, which says "clock"). The lock test needs a phone with **no screen lock** set, and takes about 3 minutes (it waits 65 s in the background).
   - Language picker only: `npm run e2e:language` (phone must be in English; wipes app data)
   - Several phones: `ANDROID_SERIAL=<serial>`

## What it changes on the phone

- `pm clear com.app.colly.babyjournal` before each test: **wipes the app's data**.
- Pushes one test photo to `Pictures/BabyDiaryE2E` and deletes it afterwards.
- Turns airplane mode on, then off again.
- The notification test turns off automatic time and moves the clock up to ~1 day forward, then sets it back from the computer's clock and turns automatic time back on. Alarms from other apps in that window may fire.
- The restore test builds a backup ZIP in the app's export format, pushes it to `Download/babydiary-appium.zip` and deletes it afterwards. It replaces the app's data (already wiped by `pm clear`).
- The app lock test sets the phone's screen lock to the PIN **2468** (`locksettings set-pin`) and removes it again in a `finally` (`locksettings clear --old 2468`). If a run is killed half way, clear it by hand: `adb shell locksettings clear --old 2468`. Keep the screen awake: with a PIN set, a screen that turns off locks the phone, and the test cannot type into the system prompt.
