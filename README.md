# BabyDiary

A calm, private diary for your baby's first years. It works offline, needs no account, and keeps photos and voice notes on the phone.

<!-- Add 3 screenshots, e.g. Home, Calendar, Memory book:
<p>
  <img src="docs/screenshots/home.png" width="240" alt="Home screen">
  <img src="docs/screenshots/calendar.png" width="240" alt="Calendar">
  <img src="docs/screenshots/book.png" width="240" alt="PDF memory book">
</p>
-->

> **Status:** MVP built and in pre-release testing. Not in the stores yet.

## Features
- **Today:** your baby's exact age (chronological or adjusted) and gentle notes for the current week
- **Memories:** photos, short notes, milestones and voice notes
- **Calendar:** a month view with filters, and the baby's age on each day
- **Vaccines:** schedules for the US, UK, Australia and Vietnam, with local reminders
- **Keepsakes:** a PDF memory book, and a ZIP export of all your data
- **Six languages:** English, Vietnamese, Spanish, Japanese, Korean and Simplified Chinese
- **Light and dark themes**

## Tech stack
| Area | Used |
|------|------|
| App | React Native, Expo SDK 58, Expo Router, TypeScript |
| Storage | SQLite (`expo-sqlite`) and local files |
| Motion | Reanimated |
| Tests | Node's built-in test runner, Maestro and Appium |

## Run it
You need Node.js 22.18 or newer, plus Xcode 26.4+ for iOS or Android Studio for Android.

```bash
cd mobile
npm install
npm run ios       # or: npm run android
```

## Check it
From `mobile/`:
```bash
npm run typecheck
npm run lint
npm test
maestro test e2e/onboarding.yaml   # one UI flow, on a running emulator or simulator
```
Real-device tests are described in [`mobile/e2e/appium/README.md`](mobile/e2e/appium/README.md).

## Project layout
```
mobile/src/app/         Screens (Expo Router)
mobile/src/components/  Shared UI
mobile/src/lib/         Age, vaccine, reminder, export and database logic, with unit tests
mobile/src/content/     Weekly content and vaccine schedules, with translations
mobile/src/i18n/        UI translations
mobile/e2e/             Maestro and Appium flows
backend/                API (in development)
admin/                  Admin app (in development)
docs/                   Product spec, design system and plans
```

## Health content
The weekly notes and vaccine schedules are general information, not medical advice, and have not yet had a clinical review. Always follow your own doctor's guidance.

## Author
Built by [Loc Nguyen](https://github.com/AustinNguyen2909) at TTL Apps.
