# Store listing: App Store and Google Play

English text. Other languages: [`store_listing_i18n.md`](store_listing_i18n.md) (machine translation, needs native-speaker review). Change both together, and keep the privacy section identical in meaning.

Wording rules: the health features "record what you enter". No medical claims, no advice, no comparison with other babies.

## Name and short texts

| Field | Text | Limit |
|---|---|---|
| App name | Colly: Baby Journal | 30 |
| Name on the phone | Baby Journal (home screen, permission prompts, inside the app). "Colly" is only used on the stores | |
| iOS subtitle | A private baby diary (20) | 30 |
| Play short description | A private baby diary for photos, milestones, vaccines and health notes. (71) | 80 |

## Full description (both stores)

Colly is a calm, private diary for your baby's first years. Write a note, add photos, record a voice note, and look back whenever you like. There is no account to create and no sign-in.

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
- Dark or light mode in orange, pink or green, and six languages: English, Vietnamese, Spanish, Japanese, Korean and Simplified Chinese
- Free, with no ads and no locked features

**What Colly does not do**
Colly stores and shows what you enter. It does not diagnose, rate, compare or advise, and it is not a medical device. For any health question, talk to your doctor or nurse.

**Privacy**
Your diary is kept on your phone, and Colly never sends it anywhere. There is no account, no ads and no tracking. Crash and usage reports are off unless you turn them on, and feedback is sent only when you tap Send. Your phone's own backup (iCloud or Google) may include it, depending on your phone settings. The export file is yours to keep or share as you choose.

## Keywords (iOS, 100 characters, comma separated, no spaces)

`journal,milestones,newborn,toddler,vaccine,growth,photos,memories,parenting,weaning,infant,keepsake`

(99 characters. "baby", "diary" and "private" are already indexed from the name and subtitle, so they are not repeated here.)

## Category and age

- Category: Lifestyle (iOS), Parenting (Google Play).
- Age rating: 4+ (iOS), Everyone (Play). It is a tool for parents and has no user-generated sharing.

## Permissions, as the stores and the app explain them

| Permission | Why | Text shown |
|---|---|---|
| Photos | add photos to diary entries | "Baby Journal uses your photos so you can add them to diary entries or attach a screenshot to feedback. Diary photos are never uploaded." |
| Microphone | record voice notes | "Baby Journal uses the microphone so you can record voice notes. Baby Journal doesn't upload them." |
| Face ID (iOS) | app lock | "Baby Journal uses Face ID to unlock your diary when the app lock is on." |
| Notifications | optional vaccine reminders | asked in the app, only if you say yes |

## App Privacy (Apple) and Data safety (Google Play)

**Answer: data is collected** (since R4 and R5: feedback, Firebase with consent). The old answer, "Data not collected", is wrong for this build. Checked against the code on 2026-12-29; confirm each type against the store forms when filling them in.

What leaves the phone:
- **Feedback** (`POST /v1/reports`): only when the user taps Send. Text, optional email and screenshot, device info (switch, on by default, shown before sending), random install ID.
- **Firebase** (Crashlytics, Performance, Analytics): only after "Share", or one crash report when the user taps Send. Advertising ID off, iOS built without ad ID support. Google Signals off (owner, 2026-12-29).
- **Update check** (`GET /v1/config`): the platform only. No ID, not stored.
- Diary entries, voice notes, health notes, foods, growth, vaccines and the baby's name and dates are never sent. Usage events say that a feature was used, including the entry type "health" or "vaccine", never the content.

**Apple App Privacy.** None is used for tracking.

| Data type | From | Linked to the user | Purpose |
|---|---|---|---|
| Contact Info: Email Address | feedback, optional | Yes | App Functionality (support) |
| User Content: Customer Support | feedback text and screenshot | Yes | App Functionality (support) |
| Identifiers: Device ID | random install and Firebase IDs | Yes for the feedback ID (stored with the report), so answer Yes | App Functionality, Analytics |
| Location: Coarse Location | Analytics, worked out from the IP address | No | Analytics |
| Usage Data: Product Interaction | Analytics | No | Analytics |
| Diagnostics: Crash Data, Performance Data | Crashlytics, Performance | No | App Functionality, Analytics |

**Google Play Data safety.**

| Data type | Required or optional | Purpose |
|---|---|---|
| Location: Approximate location | Optional | Analytics |
| Personal info: Email address | Optional | Developer communications |
| Photos and videos: Photos (feedback screenshot) | Optional | App functionality |
| App activity: App interactions | Optional | Analytics |
| App activity: Other user-generated content (feedback text) | Optional | App functionality |
| App info and performance: Crash logs, Diagnostics | Optional | Analytics |
| Device or other IDs | Optional | Analytics, Fraud prevention and security (spam limits) |

- Shared with third parties: no. Cloudflare, Google (Firebase) and Resend process data for us.
- Encrypted in transit: yes.
- Users can ask for deletion: yes, by email with the reference code. The diary itself is deleted in the app.

Phone backups: iOS and Android may back up app data to the user's iCloud or Google account. That is done by the operating system, not by the app, and does not count as collection by the developer. The app does not claim otherwise: the text above says the phone's own backup may include the diary. Android backs up only small app data (about 25 MB), so the export file stays the way to keep a large diary safe.

Other store answers:
- Apple: no tracking, so no App Tracking Transparency prompt. Export compliance: uses no encryption beyond what the OS provides (`ITSAppUsesNonExemptEncryption` is false, set in `mobile/app.json`).
- Content rights, ads and in-app purchases: none.

## Support and privacy policy

| Store field | URL |
|---|---|
| Privacy policy (both stores) | `https://ttl-apps.com/apps/colly/privacy` |
| Support URL (App Store) | `https://ttl-apps.com/apps/colly/support` |
| Marketing URL (App Store), Website (Play) | `https://ttl-apps.com/apps/colly` |

Terms: `https://ttl-apps.com/apps/colly/terms`. Copies with open points: `content/legal/`. Icon and splash brief: `docs/artwork_prompts.md`.

## Before submitting

- Re-check the App Privacy section, `content/legal/privacy_policy.md` and the live page against the build: they must say the same.
- Screenshots in all six languages (TODO). The three on the app page are from before the four-tab layout: take new ones too.
- Native-speaker review of `store_listing_i18n.md`.
