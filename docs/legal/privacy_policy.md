# BabyDiary Privacy Policy

> **Draft for review, 2026-12-20. Not legal advice.** Have it checked by a lawyer before publishing, especially for the EU/UK (GDPR), California (CCPA/CPRA), and Vietnam (the Personal Data Protection Law, in force from 1 January 2026, and its decrees).
>
> Fill in every `[TODO]`. Sections marked **(pre-release features)** describe the feedback form, optional diagnostics and the update check from `docs/prerelease_plan.md`. If the app ships before those, delete those sections and the store answer stays "Data not collected". If they ship, the store labels change too (see the end of this file).
>
> Translate into vi, es, ja, ko and zh-Hans with the same meaning; the English version is the reference.

**Last updated:** [TODO date]

BabyDiary is a baby journal app made by [TODO: developer or company name] ("we", "us"). This policy explains what happens to your information when you use BabyDiary on iPhone or Android.

## The short version

- **Your diary stays on your phone.** Entries, photos, voice notes, your baby's name and birth date, health notes, foods, growth and vaccines are stored only on your device. We never receive them.
- **No account, no ads, no tracking.** You don't sign up. We don't use an advertising ID, we don't track you across apps or websites, and we don't sell or share your information.
- **Anything you send us is your choice.** We only receive information when you send a feedback report, or if you turn on "Help improve BabyDiary". Both are optional, and neither ever includes your diary.

## 1. What stays on your phone

Everything you put into BabyDiary is saved in the app's own storage on your device:

- diary entries, photos and voice notes
- your baby's name, birth date and country
- health notes, temperatures, medicines, doctor visits, foods and reactions, growth measurements and vaccine records
- your settings (language, theme, reminders, app lock)

We have no copy and no way to see, recover or delete it. If you delete the app, this data is deleted from the device.

**Phone backups.** Your phone's own backup (iCloud Backup on iPhone, Google backup on Android) may include the app's data, depending on your phone settings. That backup is handled by Apple or Google under your account with them, not by us.

**Export files.** When you tap Export, BabyDiary creates a backup file on your phone and opens your phone's share sheet. Where that file goes (Files, Google Drive, email, another phone) is up to you. The same applies to PDF memory books, share images and the doctor summary.

## 2. Permissions the app asks for

| Permission | Used for | Notes |
|---|---|---|
| Photos | Adding photos to entries | Only the photos you pick. Copies are kept inside the app. Never uploaded |
| Microphone | Recording voice notes | Only while you record. Never uploaded |
| Notifications | Optional vaccine reminders | Scheduled on your phone. No push service is used |
| Face ID / fingerprint / device passcode | Optional app lock | Checked by your phone's operating system. The app only learns "unlocked" or "not unlocked" and never sees your face, fingerprint or passcode |

You can turn any of these off in your phone's settings. The rest of the app keeps working.

## 3. Information we receive

### 3.1 Feedback reports (pre-release features)

When you use **Report a problem** or **Suggest a feature** and tap **Send**, we receive:

- the title, description and steps you type
- a screenshot, only if you pick one
- your email address, only if you enter one, so we can reply
- if the "Attach device info" switch is on (you see a preview before sending): app version and build, operating system and version, device model, app language and theme, and the **number** of babies and entries (counts only, never their content)
- a random ID created by the app for rate limiting, which is not linked to your name, phone number or any other account

Please don't type your baby's details or health information into the form. We don't need them to fix a problem.

**Why:** to understand and fix problems, consider your suggestions, and reply if you asked us to.
**Legal basis (GDPR):** our legitimate interest in supporting and improving the app, and your request when you ask for a reply.

### 3.2 "Help improve BabyDiary" diagnostics (pre-release features, off unless you turn them on)

BabyDiary asks once whether you want to share crash reports and anonymous usage. The answer starts as **no**. You can change it any time in **Settings**.

If you turn it on, the app sends to Google Firebase (Crashlytics, Performance Monitoring and Analytics):

- **crash reports:** technical details of the error, the app screen or step it happened on, device model, operating system, app version, and free memory and disk space
- **performance data:** app start time and screen loading times
- **usage events:** which features are used, for example "entry saved (with photo: yes)", "export finished (size range)", "restore finished (success: yes/no)", "language changed (vi)". Events never include text you typed, names, dates of birth, photos, voice notes or health values.
- a random app-instance ID created by Firebase, plus general location at country level derived from your IP address by Google

Google Signals and advertising IDs are turned off. We don't use this data for advertising or to identify you.

**If you leave it off:** nothing is sent. If the app crashes, the report stays on your phone, and the next time you open the app we ask whether you'd like to send that one report. If you say no, it's deleted.

**Legal basis (GDPR):** your consent, which you can withdraw in Settings at any time.

### 3.3 Update check (pre-release features)

When the app opens, it asks our server whether a newer version is required or whether there is an announcement. This request contains the app version and platform. Like any internet request, our server provider sees your IP address. We don't store it with the request.

**Legal basis (GDPR):** our legitimate interest in keeping the app working and secure.

## 4. Who processes it for us

| Provider | What for | Where |
|---|---|---|
| Cloudflare, Inc. (Workers, D1, R2) | Receiving and storing feedback reports and screenshots; the update check | Global network; storage location [TODO: check the D1/R2 region] |
| Google LLC (Firebase Crashlytics, Performance Monitoring, Analytics) | Optional diagnostics, only if you turn them on | United States and other countries |
| [TODO: email provider] | Sending replies to feedback, only if you gave your email | [TODO] |
| Apple and Google (App Store, Google Play) | App downloads and store statistics, under their own policies | — |

These providers process data on our behalf under their data processing terms. Where data leaves the EU/UK, they rely on Standard Contractual Clauses or the EU-US Data Privacy Framework. [TODO: confirm for each provider]

We don't sell your personal information and we don't share it for advertising.

## 5. How long we keep it

- **Feedback reports and screenshots:** until the report is closed, then deleted within [TODO, proposal: 12 months]. Your email address is deleted together with the report.
- **Crash reports:** kept by Firebase Crashlytics for 90 days.
- **Analytics events:** kept for [TODO: the retention set in Google Analytics, proposal: 2 months, the shortest option].
- **Update check:** not stored.

## 6. Children

BabyDiary is made for parents and caregivers, not for children to use, and it isn't directed at children. Information about your baby stays on your phone and is never sent to us. If you think a child has sent us a feedback report, contact us and we'll delete it.

## 7. Your choices and rights

- **Diary data:** you're in full control on your phone. Delete an entry, delete a baby's diary in Settings (Delete [name]'s diary), or delete the app.
- **Diagnostics:** turn "Help improve BabyDiary" off in Settings at any time.
- **Feedback:** you can ask us to see, correct or delete a report you sent. Give us the reference code shown after sending (for example BD-7K2Q), or the email address you used.

Depending on where you live (for example the EU, UK, California or Vietnam), you may have the right to access, correct, delete or move your personal data, to object to or restrict its use, to withdraw consent, and to complain to your data protection authority. Write to [TODO: privacy email] and we'll reply within 30 days. Because we don't have accounts, we can only find data you sent us if you tell us the reference code or email address.

## 8. Security

Your diary is protected by your phone's own security (device encryption and your screen lock), and optionally by BabyDiary's app lock. Feedback and diagnostics are sent over encrypted connections (HTTPS). Only the developer can open the feedback admin portal, and it's protected by sign-in.

## 9. Changes to this policy

If we change what the app sends or receives, we'll update this page and the date above, and for important changes we'll tell you in the app before the change applies.

## 10. Contact

[TODO: developer or company name]
[TODO: postal address, required for EU/UK users and by some app stores]
Email: [TODO: privacy@babydiary.app]
Website: [TODO: https://babydiary.app/privacy]

---

## Notes for the owner (not part of the published page)

**Store answers once the pre-release features ship** (they replace "Data not collected" in `docs/store_listing.md`):

- **Apple App Privacy:**
  - Diagnostics: Crash Data and Performance Data.
  - Usage Data: Product Interaction.
  - Contact Info: Email Address, only from feedback.
  - User Content: Customer Support, the feedback text and screenshot.
  - Identifiers: Device ID, the random install ID.
  - All of these "not linked to you", "not used for tracking". Check whether "linked" applies to email in feedback; most apps answer "linked" for it.
- **Google Play Data safety:**
  - Collected: crash logs, diagnostics, app interactions, email address (optional), other user-generated content (feedback), device or other IDs.
  - Shared with third parties: none (processors don't count as sharing).
  - Encrypted in transit: yes. The user can request deletion: yes.
  - Optional: yes for everything except the update check.
- **Vietnam:** the PDPL needs a check on whether sending feedback or diagnostics abroad (Cloudflare, Google) requires a cross-border transfer impact assessment. Ask a local lawyer.
- **Remove these sections if they don't ship:** 3.1, 3.2, 3.3, the providers table and the retention lines. The short version then says: "We never receive any information from the app."
