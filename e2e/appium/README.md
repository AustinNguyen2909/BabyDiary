# Real-device E2E (Appium, Android)

Covers the Week 8 checks that need real hardware: notification delivery with the clock moved forward, airplane mode (photo entry, export, memory book), a voice note recorded to its 2-minute cap, and a 12-month memory book with a photo per month. The Maestro flows in `e2e/*.yaml` stay the emulator/simulator suite.

## Run

1. Connect a phone with USB debugging on and the screen unlocked, kept awake (Developer options → Stay awake). Device language **English** (the date picker and notification text are matched in English).
2. Install a **release** build, so no Metro is needed and timings are real:
   `CI=1 npx expo run:android --variant release --device <serial>`
3. `npm run e2e:appium` in one terminal, `npm run e2e:device` in another.
   - One test: `ONLY="12-month" npm run e2e:device`
   - Language picker only: `npm run e2e:language` (phone must be in English; wipes app data)
   - Several phones: `ANDROID_SERIAL=<serial>`

## What it changes on the phone

- `pm clear com.babydiary.app` before each test: **wipes the app's data**.
- Pushes one test photo to `Pictures/BabyDiaryE2E` and deletes it afterwards.
- Turns airplane mode on, then off again.
- The notification test turns off automatic time and moves the clock up to ~1 day forward, then sets it back from the computer's clock and turns automatic time back on. Alarms from other apps in that window may fire.
