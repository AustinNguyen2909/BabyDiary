> **Published copy.** The live page is `https://ttl-apps.com/apps/colly/privacy`, from `content/apps/colly/privacy.mdx` in the portfolio repo (Hello-World). Change both files together: the text below the line is the same. Not legal advice.

---

# Privacy Policy — Colly

_Last updated: 2026-12-29_

This policy explains how **Colly** ("the app"), developed by Loc Nguyen ("we", "us"), handles your information on iPhone and Android.

## The short version

- **Your diary stays on your phone.** Entries, photos, voice notes, your baby's name and birth date, health notes, foods, growth and vaccine records are never sent to us.
- **No account, no ads, no tracking.** We don't use an advertising ID, follow you across apps or websites, or sell your information.
- **Crash and usage reports are off unless you turn them on.** Feedback is sent only when you tap Send.

## What stays on your phone

Everything you enter is stored in the app's own storage on your device: diary entries, photos, voice notes, your baby's name, birth date and country, health notes, foods, growth, vaccine records and settings. We have no copy, so we can't see, recover or delete it.

- **Phone backups:** your phone's own backup (iCloud or Google) may include the app's data, depending on your settings. Apple or Google handles it under your account with them.
- **Files you export or share:** export files, PDF memory books, share images and doctor summaries go only where you choose to send them.

## Permissions

- **Photos:** to add the photos you pick to entries, or a screenshot to feedback.
- **Microphone:** to record voice notes, only while you record.
- **Notifications:** for optional vaccine reminders, scheduled on your phone.
- **Face ID, fingerprint or passcode:** for the optional app lock. Your phone does the check, and the app only learns whether it passed.

You can turn these off in your phone's settings.

## What we receive

### Feedback you send

When you report a problem or suggest a feature and tap Send, we receive:

- the title, description and steps you type
- a screenshot, only if you add one. Our server removes hidden details such as location from the picture
- your email address, only if you enter it, so we can reply
- device information, unless you switch it off: app version and build, operating system and version, device model, app language and theme, and how many babies and entries you have (the numbers only). You see exactly what is attached before you send
- a random ID made by the app, used to limit spam

To limit spam, our server also keeps a scrambled (hashed) form of your IP address with a request count. Once it is more than a day old, it is deleted when the next report arrives.

Please don't write your baby's details or health information in feedback, and check that your screenshot doesn't show them.

### Crash and usage reports, only if you turn them on

The app asks once if you want to help improve Colly. Nothing is shared unless you choose Share, and you can change this at any time in Settings → Share crash reports and usage. When it is on, the app sends to Google Firebase:

- **Crash and error reports:** technical details of the error, the screens opened before it, device model, operating system and app version, and device state such as free memory
- **Performance data:** how long the app takes to start, connect to our server and finish tasks such as an export, and its processor and memory use
- **Usage events:** which features are used. For example, that an entry was saved, its type (diary, milestone, vaccine or health) and whether it has a photo or voice note, that a health note or measurement was added, how many babies you have, or that an export worked. Events never include what you wrote, names, dates of birth, photos, recordings or health values
- random IDs made by Firebase for this installation of the app, and an approximate location, such as your city, that Google works out from your IP address. The app doesn't use your phone's location

**If it is off,** none of this is sent. After a crash, the report stays on your phone and the app asks whether you want to send that one report. If you say no, it is deleted. If you turn sharing on later, a report still waiting on your phone is sent.

### Update check

When you open the app or return to it, it asks our server whether an update is required and whether there is an announcement. It sends only whether you use iPhone or Android. As with any internet request, our hosting provider sees your IP address. We don't store it for this check.

### Emails

If you email us, we receive your address and message, and use them only to reply.

## Why we use it

We use feedback to fix problems, consider suggestions and reply to you. We use crash and usage reports to find faults and improve the app, and the update check to keep it working and secure. Where the law asks for a legal basis (for example in the EU and UK), it is your consent for crash and usage reports, and our legitimate interest in supporting, improving and securing the app for the rest. You can withdraw consent in Settings at any time.

## Services we use

- **Cloudflare:** hosts our server and stores feedback and screenshots. [Privacy policy](https://www.cloudflare.com/privacypolicy/)
- **Google Firebase** (Crashlytics, Performance Monitoring and Google Analytics): crash and usage reports, only with your agreement. [Firebase privacy](https://firebase.google.com/support/privacy) and [Google privacy policy](https://policies.google.com/privacy)
- **Resend:** sends our email replies to feedback. [Privacy policy](https://resend.com/legal/privacy-policy)

These companies may process information outside your country, including in the United States. Apple and Google also provide the app stores under their own privacy policies.

## How long we keep it

- **Your diary:** on your phone until you delete it.
- **Feedback, screenshots and replies:** as long as we need them to handle the report and improve the app, or until you ask us to delete them.
- **Crash reports:** Firebase keeps them for 90 days.
- **Performance data:** Firebase keeps it for up to 60 days.
- **Usage events:** Google Analytics keeps event data linked to a random app ID for up to 14 months. Totals that don't identify anyone may be kept longer.

After these periods, Google may take some more time to remove the data from its backups.

## Your choices and rights

- Delete an entry, delete a baby's diary (tap the baby's name, then the pencil), or delete the app.
- Turn crash and usage reports off in Settings.
- Ask us to show, correct or delete feedback you sent. Include the reference code shown after sending (for example BD-7K2Q) or the email address you used, because we have no accounts to look you up by.

Depending on where you live, you may have other rights over your personal data, such as to object to its use or receive a copy, and to complain to your data protection authority. Email us to use them.

## Security

Feedback, crash and usage reports are sent over encrypted connections. Your diary is protected by your phone's own security. The optional app lock is a screen lock: it doesn't encrypt your diary or your export files, so keep those somewhere safe.

## Children

Colly is made for parents and caregivers. It is not directed at children.

## Changes

We may update this policy. Changes are posted on this page, and we will update it before the app starts to send or receive any new kind of information.

## Contact

Email [locnguyen3039@gmail.com](mailto:locnguyen3039@gmail.com) with any questions.

---

## Owner notes (not published)

Checked against the code on 2026-12-29: `mobile/src/lib/events.ts`, `monitoring.ts`, `feedback.ts`, `remote-config.ts`, `mobile/firebase.json`, `backend/src/`. Change the policy first if any of them sends something new. Store answers: `content/store/store_listing.md`. Google Analytics (owner, 2026-12-29): Google Signals off, data retention 14 months. Deletion requests: "Delete report" in the admin portal, steps in `admin/README.md`.

Still open:
- **Lawyer check**, especially GDPR (EU/UK), CCPA/CPRA (California) and Vietnam's Personal Data Protection Law, including whether sending feedback and diagnostics to Cloudflare and Google needs a cross-border transfer assessment.
- **Postal address:** not on the page. EU/UK users and some store forms may need one.
- **Contact address:** the page uses the Gmail address. `support@ttl-apps.com` sends replies; forwarding to the inbox is confirmed (owner, 2026-12-30), so the pages can switch to it.
- **Translations** into vi, es, ja, ko and zh-Hans. English is the reference.
