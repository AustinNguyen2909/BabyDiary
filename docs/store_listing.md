# Store listing: App Store and Google Play

English text. Other languages: TODO (vi, es, ja, ko, zh-Hans). Translate after this text is final, and keep the privacy section identical in meaning.

Wording rules: the health features "record what you enter". No medical claims, no advice, no comparison with other babies.

## Name and short texts

| Field | Text | Limit |
|---|---|---|
| App name | BabyDiary | 30 |
| iOS subtitle | A private baby diary (20) | 30 |
| Play short description | A private baby diary for photos, milestones, vaccines and health notes. (71) | 80 |

## Full description (both stores)

BabyDiary is a calm, private diary for your baby's first years. Write a note, add photos, record a voice note, and look back whenever you like. There is no account to create and no sign-in.

**Keep the memories**
- Diary entries with photos and voice notes
- Milestones: smiles, rolling over, first steps and more
- A "Firsts" timeline of every milestone you logged
- "On this day" memories, and a card on each monthly birthday
- A calendar of every day with an entry, and search across all your notes
- A memory book you can print or save as a PDF
- Share one memory as an image card, with or without your baby's name and age
- More than one baby, each with their own diary

**Keep track**
- A vaccine schedule for your country, with a banner when one is due and a place to tick it off
- A health log: temperatures, symptoms, medicines and doctor visits, exactly as you type them
- First foods, with the date and whether there was a reaction
- A growth log of weight, length and head size, in kg and cm or lb and in, shown as a simple chart of your baby's own values
- "Show the doctor": one large, easy-to-read screen of the last 7, 30 or 90 days to show at an appointment

**Yours to keep**
- Optional app lock with Face ID, fingerprint or your phone's passcode
- Export everything to one file (entries, photos and voice notes), and restore it on another phone
- Light and dark looks, and six languages: English, Vietnamese, Spanish, Japanese, Korean and Simplified Chinese
- Free, with no ads and no locked features

**What BabyDiary does not do**
BabyDiary stores and shows what you enter. It does not diagnose, rate, compare or advise, and it is not a medical device. For any health question, talk to your doctor or nurse.

**Privacy**
Your diary is kept on your phone. BabyDiary has no account, no server, no ads and no analytics, and never sends your diary anywhere. Your phone's own backup (iCloud or Google) may include it, depending on your phone settings. The export file is yours to keep or share as you choose.

## Keywords (iOS, 100 characters, comma separated, no spaces)

`journal,milestones,newborn,toddler,vaccine,growth,photos,memories,parenting,weaning,infant,keepsake`

(99 characters. "baby", "diary" and "private" are already indexed from the name and subtitle, so they are not repeated here.)

## Category and age

- Category: Lifestyle (iOS), Parenting (Google Play).
- Age rating: 4+ (iOS), Everyone (Play). It is a tool for parents and has no user-generated sharing.

## Permissions, as the stores and the app explain them

| Permission | Why | Text shown |
|---|---|---|
| Photos | add photos to diary entries | "BabyDiary uses your photos so you can add them to diary entries. BabyDiary doesn't upload them." |
| Microphone | record voice notes | "BabyDiary uses the microphone so you can record voice notes. BabyDiary doesn't upload them." |
| Face ID (iOS) | app lock | "BabyDiary uses Face ID to unlock your diary when the app lock is on." |
| Notifications | optional vaccine reminders | asked in the app, only if you say yes |

## App Privacy (Apple) and Data safety (Google Play)

**Answer: Data not collected.**

Reasoning, checked against the code (2026-12-18):
- No account, sign-in or user identifier.
- No server. The app makes no network calls of its own. The dependency list (`package.json`) has no analytics, advertising, attribution or crash-reporting SDK.
- Diary entries, photos, voice notes, health notes, foods and growth are stored only in the app's folder on the phone (SQLite and files).
- Vaccine reminders are local notifications, scheduled on the phone (`enableRemoteNotifications` is false). No push token is requested.
- The export file and the image card are created on the phone and shared only when the parent chooses to, through the phone's share sheet.
- Both stores define "collected" as data sent off the device to the developer or a third party. Nothing is sent off the device by the app.

Phone backups: iOS and Android may back up app data to the user's iCloud or Google account. That is done by the operating system, not by the app, and does not count as collection by the developer. The app does not claim otherwise: the text above says the phone's own backup may include the diary. Android backs up only small app data (about 25 MB), so the export file stays the way to keep a large diary safe.

Other store answers:
- Google Play Data safety: no data collected, no data shared. Data is not encrypted in transit because it is never in transit. The user can delete data by deleting the app or a baby's diary in Settings.
- Apple: no tracking, so no App Tracking Transparency prompt. Export compliance: uses no encryption beyond what the OS provides (`ITSAppUsesNonExemptEncryption` check before submission).
- Content rights, ads and in-app purchases: none.

## Support and privacy policy

TODO: support URL and privacy policy URL (both stores require one). Drafts: `docs/legal/privacy_policy.md`, `docs/legal/terms_of_use.md`, `docs/legal/support.md` (publish on the website, R2). Icon and splash brief: `docs/artwork_prompts.md`.

## Before submitting

- Re-check this file against the build: if a network call, analytics or account is ever added, "Data not collected" is no longer true.
- Screenshots in all six languages (TODO).
- Translate this file (TODO).
