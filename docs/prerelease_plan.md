# BabyDiary: Pre-release Plan (feedback, monitoring, admin, website)

Status: **agreed 2026-12-19** (decisions at the end; domain and accounts still open). Updated 2026-12-21: admin portal runs locally (no domain), gaps and weekly schedule in §6. Runs after Phase 2 testing (M6) and before Phase 3 (`docs/phase3_plan.md`).

**Status 2026-12-30:** done: R1 except the Apple Developer account, R2 (page live; the updated privacy, terms and support texts are deployed from the portfolio repo, owner), R3, R4, R5, R7 except What's new. R6 (a real reply email was sent), R8 (S22 and iPhone 11). Open: R9 (privacy answers and translations drafted; screenshots, native and legal review left), the R0 hand checks, the iOS run of the UI work, the Play closed test, the App Store link in `mobile/src/components/UpdateRequired.tsx`. Details: `mobile/PROGRESS.md`.

Goal: before we charge anyone, we must (1) hear from users, (2) see crashes and slow screens before users do, (3) have one place to watch both, and (4) have a website that brings people in and gives the stores the support and privacy URLs they require.

## 0. The decision to make first: privacy promise

Today the app promises **"no account, no server, no ads and no analytics"**, and the store forms say **"Data not collected"** (`content/store/store_listing.md`). Phase 3 says "add no tracking to the app". Firebase Analytics, Crashlytics and a feedback form all send data off the phone, so that promise must change **before** they ship.

| Option | What users get | Store label | Recommendation |
|---|---|---|---|
| A. Always on | Crash + usage data from everyone | Diagnostics + Usage data, "not linked to you, not used for tracking" | No: breaks the promise we made in Phase 2 |
| **B. Ask once, default off (chosen)** | One screen after an update: "Help improve BabyDiary? Sends crash reports and anonymous usage. Never your diary, photos or baby's details." Switch in Settings | Same as A (the label covers what *can* be sent) | **Yes.** Keeps trust; enough data at our size |
| C. Crashes only, no analytics | Crash data only | Diagnostics only | Not chosen |

**Decided 2026-12-19: option B.**

Whatever we choose, these stay true and go in the privacy policy:
- No diary text, photo, voice note, baby name, birth date, health, food, growth or vaccine data ever leaves the phone through monitoring.
- No advertising ID (IDFA / Android Ad ID), no App Tracking Transparency prompt, no ad SDK.
- Feedback is sent only when the user taps Send, and they see what is attached.

## 1. In-app feedback: report a problem, request a feature

**Where:** Settings → "Help & feedback" with two rows: **Report a problem** and **Suggest a feature**. Also offered after a crash on the next launch ("BabyDiary closed unexpectedly. Tell us what happened?").

**The form (one screen, two modes):**
| Field | Problem | Feature |
|---|---|---|
| Title (short) | required | required |
| What happened / what you'd like | required, 2000 chars | required, 2000 chars |
| Steps / how often | optional | – |
| Screenshot | optional, picked by the user, max 1, resized ≤ 1 MB | optional |
| Email for a reply | optional | optional |
| "Attach device info" switch, on, with a preview | app version, build, OS, device model, language, theme, number of babies/entries (counts only) | same |

**Offline:** the report is saved to SQLite (`outbox` table) and sent when online, retried with back-off. The user sees "Sent" or "Will send when you're online".

**After sending:** a reference code (e.g. `BD-7K2Q`). If the user gave an email, we can **reply by email** from the admin portal (decided). Without an email there is no way to answer, and the form says so.

**Feature requests are private** (decided): only the owner sees them. No public roadmap or voting page.

**Privacy guard:** the form never auto-attaches diary content or logs that may contain it. The preview shows exactly what is sent.

## 2. Crash and performance monitoring (Firebase, free Spark plan)

| Tool | Watch | Notes |
|---|---|---|
| **Crashlytics** | Crash-free users per version, top crashes, non-fatal errors | Log caught errors that matter: DB migration, export, restore, notification scheduling, photo save. Breadcrumbs = screen names only |
| **Performance Monitoring** | App start time, screen render, slow/frozen frames, custom traces | Custom traces: `db_open_migrate`, `export_zip`, `restore_zip`, `book_render`, `search_query`. Package and setup to verify at build time |
| **Analytics** (opt-in) | Retention D1/D7/D30, feature use, funnel | Events list below. Google Signals off, ad ID off |
| Store consoles | Android vitals (ANR, crash, slow start), App Store Connect crashes, ratings | Free, no SDK; check weekly |

**What Crashlytics sends, and when (option B):**
- **User said yes:** every crash is sent automatically the next time the app opens (iOS cannot send while crashing). Nothing for the user to do. Non-fatal errors we record with `recordError` and short `log()` lines (screen names, step names, never content) are attached to the next report.
- **User said no or has not decided:** crash reports stay on the phone. On the next launch the app asks once for that crash: "BabyDiary closed unexpectedly. Send the crash report?" (`checkForUnsentReports` → `sendUnsentReports` or `deleteUnsentReports`). The same screen offers "Tell us what happened" (the problem form).
- **How the owner hears about it:** Crashlytics emails a new issue, a regressed issue (came back after being closed) and a velocity alert (one crash hitting many users fast). Free on the Spark plan. Slack or Jira integrations are optional.
- Crashlytics is not a general log stream: it keeps the last ~64 kB of `log()` lines per session and sends them only with a crash or recorded error. Feedback reports go to our own API, not to Crashlytics.

**Events (no content, no free text, no names):**
`onboarding_done`, `entry_saved {type, has_photo, has_voice}`, `baby_added {count}`, `export_done {ok, size_bucket}`, `restore_done {ok}`, `book_opened`, `share_card`, `search_used`, `health_log_saved` (no kind: it is health data), `growth_saved`, `doctor_summary_opened`, `reminder_opened`, `app_lock_on`, `feedback_sent {kind}`, `settings_language {lang}`. Later for Phase 3: `paywall_shown`, `trial_started`.

**Technical notes (checked 2026-12-19 against the Expo and React Native Firebase docs; recheck at build time):**
- Packages: `@react-native-firebase/app`, `/crashlytics`, `/analytics`, `/perf` via `npx expo install`; plugins in `app.json`; `googleServicesFile` for both platforms. Does not run in Expo Go (we already use dev builds).
- RNFB v27 on iOS needs **dynamic frameworks** (`expo-build-properties` → `ios.useFrameworks: "dynamic"`), not static. Requires New Architecture, Xcode 26.2+, iOS 15+, minSdk 24.
- Collection **off by default** in `firebase.json` (`analytics_auto_collection_enabled: false`, `crashlytics_auto_collection_enabled: false`), turned on by the consent switch (`setAnalyticsCollectionEnabled`, `setCrashlyticsCollectionEnabled`).
- iOS: analytics plugin option `withoutAdIdSupport: true` (no IDFA). Android: turn off ad ID collection in `firebase.json` and remove the `AD_ID` permission; verify in the merged manifest.
- Upload dSYMs (iOS) and mapping/symbols (Android) on every release build, or stack traces are unreadable.
- Crashlytics has **no public REST API** for issues. The admin portal links to the Firebase console for crashes instead of copying them. BigQuery export (daily, free sandbox) is a later option if we want crash counts on our own dashboard.

## 3. Admin portal and API (Cloudflare free tier)

```
App ──HTTPS──▶ Worker API (<name>.workers.dev, later api.<domain>) ──▶ D1 (reports, config)
                                                              └──▶ R2 (screenshots)
Admin portal (runs on the owner's computer only) ──▶ same D1 + R2 through Wrangler remote bindings
Website + blog (<domain>, Pages, static)                  ← the only part that needs the domain
Firebase console ◀── links from the admin portal (crashes, performance, analytics)
```

**Domain (2026-12-21):** only the website and blog need the domain. The API can start on the free `*.workers.dev` address and move to `api.<domain>` later (the app reads the base URL from one constant, so a build made before the move must keep working: keep the `workers.dev` route alive). The admin portal is **not deployed**: the owner runs it locally (`npm run dev` in `admin/`), and it reads and writes the production D1 and R2 through Wrangler remote bindings with the owner's Cloudflare login. No public admin URL, no Cloudflare Access, no `/admin/*` routes on the public Worker. Replies by email are sent from the local portal with the email service key in `admin/.dev.vars` (never committed).

**Free limits that matter (Dec 2026):** Workers 100k requests/day, 10 ms CPU each · D1 5 GB, 5M rows read and 100k written per day · R2 10 GB, 1M writes and 10M reads per month, free egress (price changes Jan 2027) · Pages 500 builds/month. Far more than a pre-launch app needs.

**API (Worker, TypeScript, one file to start):**
| Endpoint | Does |
|---|---|
| `POST /v1/reports` | Create problem/feature report. Validates sizes and fields, returns reference code |
| `POST /v1/reports/:id/screenshot` | Upload one image to R2 (≤ 1 MB, image types only) |
| `GET /v1/config` | Remote config: minimum supported version, "update available" message, feature flags, announcement. Cached at the edge |

**Abuse protection:** per-install random ID (not tied to a person), per-IP and per-install rate limits (Workers rate limit binding if available on free, else a D1 counter), body size limits, strict JSON schema. App Attest / Play Integrity later if spam appears.

**D1 tables:** `report (id, code, kind, title, body, steps, email, device_json, app_version, os, lang, status, priority, created_at, updated_at)`, `report_note (report_id, text, created_at)`, `config (key, value)`. Status: new → triaged → planned → in progress → fixed in <version> / won't do / duplicate.

**Admin portal (local app on the owner's computer, talks to D1/R2 directly):**
1. **Inbox:** new reports, filter by kind/status/version/language, search.
2. **Bug list:** problems grouped by status and version, with priority.
3. **Feature requests:** sorted by how many times asked (merge duplicates into one, count goes up).
4. **Health panel:** links to Crashlytics (crash-free %), Performance, Analytics, Play vitals, App Store Connect; current minimum version and announcement (editable).
5. **Weekly check (manual, 15 min):** crash-free users ≥ 99.5%, no new top crash, reports triaged, ratings answered.

Alerts: Crashlytics email alerts for new and regressed issues (free). New report → email to the owner.

**Email (replies to users, decided):**
- Sending: the Worker's `send_email` binding can only send to verified addresses (good for alerts to the owner). Replies to users need a sending service: Resend free tier (about 3,000 emails/month) or Cloudflare Email Sending. Checked 2026-12-24: since 2026-11-24 Cloudflare Email Sending is on the Workers Free plan **only to verified destination addresses** (enough for R3.6 owner alerts, owner already has a Cloudflare account and a domain); sending to any address (replies to users, R6.4) needs Workers Paid ($5/month, 3,000 emails included), so Resend stays the free choice for replies. Confirm on developers.cloudflare.com when R3.6 is built. Sender `support@<domain>` with SPF, DKIM and DMARC set in Cloudflare DNS.
- Receiving: Cloudflare Email Routing (free) forwards `support@<domain>` to the owner's inbox, so a user's answer arrives there.
- Every reply is stored as a `report_note` with direction "out". A user's email address is used only to answer that report and is deleted with the report.

## 4. Other monitoring and user-experience features

**In scope (decided 2026-12-19):**

| # | Feature | Why | Cost | When |
|---|---|---|---|---|
| 1 | **Remote config + force update** (`/v1/config`) | Stop a broken version, announce a fix, switch a feature off without a release | S | With the API, before release |
| 3 | **Ask for a rating** (`expo-store-review`) after a happy moment (10th entry, first book), never after an error; the OS limits it to 3 times a year | Ratings drive store ranking | S | Before release |
| 4 | **"What's new"** sheet after an update | Users find new features (search, health, growth) | S | Release |
| 5 | **Backup health signal**: count export/restore success and failure (no content), through analytics events | Phase 3 says a backup that does not restore stops all work; we need the number now | S | With analytics |
| 6 | **Big-diary performance test**: seed 5 years, 3 babies, 3,000 photos; measure start, Home, search, book | Long-term users are our best users; find slow paths before they do | M | Before release |

**Moved to `docs/phase3_plan.md` → "Deferred from the pre-release plan"** for a later decision: EAS Update (over-the-air fixes), public roadmap and voting, beta group, in-app survey, home-screen widget.

## 5. Website, blog and SEO (and store search, ASO)

**Changed 2026-12-24 (owner):** for the first release the app page lives on the owner's portfolio site at `https://ttl-apps.com/apps/colly` (built in the portfolio site's own repo, not in `web/`): what the app is, store badges, privacy policy, terms and support (with the support email). The app's own domain, the Astro site in `web/` (R2.2–R2.5), the web report form, the press kit, SEO and the blog (R10) moved to `docs/phase3_plan.md` → "Moved from the pre-release plan". The text below is kept as the plan for that later site.

**Site (Phase 3):** in `web/`, domain to be confirmed, on Cloudflare Pages, built with **Astro** (decided), six languages with `/vi/`, `/es/`, `/ja/`, `/ko/`, `/zh-hans/` and `hreflang` tags. Cloudflare Web Analytics (no cookies) for visits.

**Pages for launch:**
- Home: what it is, screenshots, store badges, "private: stays on your phone" message.
- Features: diary, voice notes, firsts, health/growth log, memory book, more than one baby.
- **Privacy policy** and **Support** (fills the TODO in `content/store/store_listing.md`; both stores require them). Support links to the same report form (web version posts to the same API; Turnstile on the web form).
- Press kit: icon, screenshots, short description.
- iOS Smart App Banner and Android app links on every page.

**Blog plan (2 posts/month to start; useful, not health advice):**
| Theme | Example posts | Search intent |
|---|---|---|
| Keepsakes | "What to write in a baby journal: 50 prompts", "Baby's first year memory book ideas" | high, matches the app |
| Milestones (record, not advise) | "Baby firsts checklist to remember", "Month-by-month photo ideas" | high |
| Organising | "How to keep baby photos safe: backup checklist", "Sharing baby photos privately with family" | medium, links to Phase 3 |
| Twins / siblings | "Keeping a diary for twins" | low competition |
| Local (vi, ja, ko) | Translated top posts, plus local customs (e.g. first-birthday traditions) | low competition in non-English |

Health topics (fever, vaccines, food reactions) need clinical review before publishing, the same rule as in-app content. Link to official sources instead.

**SEO basics:** sitemap + robots, Google Search Console and Bing Webmaster, `SoftwareApplication` and `FAQPage` structured data, fast pages (static, small images), one clear keyword per page, internal links from each post to a feature page and the store.

**ASO (store search):** keyword research per language for title/subtitle (iOS 30 chars each, keywords field 100 chars), screenshots with captions in each language, preview video, answer every review in the first months. Track ranks and conversion in App Store Connect and Play Console (free).

## 6. Build order

Same workflow as Phase 2 (`docs/workflow.md`): one task at a time, worker → review → Planner validates → commit. The repo is a workspace (`AGENTS.md`): app code in `mobile/`, API in `backend/`, admin portal in `admin/`, website and blog in `web/`.

| Step | What | Folder | Size | Depends on | Done when |
|---|---|---|---|---|---|
| **R0** | Finish Phase 2 M6: Android ↔ iPhone move, hand checks on the iPhone, new iOS bundle ID | mobile | M | – | All M6 items ✅ in `mobile/PROGRESS.md` |
| **R0.1** | Workspace layout: app moved to `mobile/`, empty `web/`, `admin/`, `backend/` | all | S | – | ✅ 2026-12-19 |
| **R1** | Create Firebase, Cloudflare, email-sending, Apple Developer and Play Console accounts owned by the project (not a client team); pick the new iOS bundle ID | – | S | – | Accounts exist, owner has the logins; bundle ID set in `mobile/app.json` |
| **R2** | App page on the portfolio site `ttl-apps.com/apps/colly`: short intro, store badges, privacy policy, terms, support (from `content/legal/`). The own website moved to Phase 3 | portfolio repo | S | – | Live; URLs added to `content/store/store_listing.md` |
| **R3** | Worker API + D1 + R2: reports, screenshot, config; rate limits; tests | backend | M | – (code and local tests now; deploy needs R1) | `curl` tests pass; limits enforced |
| **R4** | Help & feedback screen, outbox; 6 languages; Maestro flow (R4.1 done 2026-12-24; the "tell us what happened" crash prompt moved to R5, it needs Crashlytics to know a crash happened) | mobile | M | R3 | A report sent offline arrives after reconnect |
| **R5** | Firebase Crashlytics + Perf + Analytics, consent screen + Settings switch, unsent-crash prompt + "tell us what happened" (opens the R4 form), events incl. backup health (#5), dSYM/mapping upload | mobile | M | R1 | Test crash reaches the console only after consent or after "Send"; no event carries content (DebugView) |
| **R6** | Admin portal, run locally against production D1/R2: inbox, bug list, private feature requests, reply by email, health links, config editor | admin | M | R3 | Owner triages a report and the user receives the reply email |
| **R7** | Remote config check + force update (#1), rating prompt (#3), What's new (#4) | mobile | S–M | R3 | Force update tested on an old build |
| **R8** | Big-diary performance test and fixes (#6) | mobile | M | R5 | Start < 2 s, search < 300 ms on a 5-year diary on the iPhone 11 and Galaxy S22 (older Android dropped by the owner, 2026-12-30) |
| **R9** | Store update: new privacy labels, Data safety form, policy text, translated listing | docs, web | S | R4, R5 | Forms match what the build sends |
| ~~R10~~ | Blog: moved to Phase 3 with the own website (2026-12-24) | | | | |

Then public release → Phase 3 go/no-go.

### Gaps found in review (2026-12-21)

1. **Google Play closed test.** New personal Play developer accounts (created after Nov 2023) must run a closed test with at least 12 testers for 14 days in a row before production. Check the account type; if it applies, the test starts in W4 at the latest, and it sets the release date.
2. **New iOS bundle ID** (`com.babydiary.app` is taken on Apple) blocks the Firebase iOS app (R5), the Smart App Banner (R2) and the first TestFlight build. Moved into R1.
3. **Force update must be in the first public build** (R7): builds released without the config check can never be forced to update.
4. **R1 blocks deploys, not code.** Backend and website are written and tested locally now; deploy when the accounts exist.
5. **Translations take time**: store listing in 5 languages, screenshots in 6, native speakers for the privacy wording. Send them out in W1, not in R9.
6. **Privacy policy changes twice**: publish the drafts in `content/legal/` on the portfolio page with R2, update after R4 and R5 add feedback and Firebase (R9).
7. **Phase 2 leftovers** (part of R0): ~~large export and restore (3,000 photos) on an older Android~~ (dropped 2026-12-30); ~~Face ID on the iPhone~~ (good, owner, 2026-12-30); ~~iOS upgrade test~~ (done 2026-12-19); a photo picked on the iPhone moved to Android.
8. **Notification icon** set to the monochrome mark (`mobile/app.json`, 2026-12-21): check it on a rebuilt Android app.

### Weekly schedule (weeks start Monday)

| Week | Focus | Steps | Done when |
|---|---|---|---|
| **W1** Dec 21–27 | Unblock + start code | R1 (owner): domain, accounts, iOS bundle ID; send store texts for translation. Code: R3.1 (API, reports) and R2.1 (website skeleton), locally | Logins exist; R3.1 and R2.1 committed |
| **W2** Dec 28–Jan 3 | Backend + website | R3.2–R3.4 (screenshot, rate limits, config); R2 app page on ttl-apps.com (privacy, terms, support) | All API `curl` checks pass locally |
| **W3** Jan 4–10 | Deploy + monitoring | Deploy API (workers.dev); privacy and support URLs into `content/store/store_listing.md`. R5 Firebase with consent | Privacy and support URLs live; test crash only after consent |
| **W4** Jan 11–17 | Release features | R4 feedback + outbox; R7 force update, rating, What's new. Release-candidate build → Play closed test (14 days) + TestFlight | Offline report arrives; force update tested; closed test running |
| **W5** Jan 18–24 | Owner tools + speed | R6 local admin portal with email replies; R8 big-diary test incl. large export/restore | Reply reaches a user; start < 2 s, search < 300 ms |
| **W6** Jan 25–31 | Store | R9 labels, Data safety, translated listings, screenshots; R0 leftovers; submit after the closed test ends (~Jan 31) | Both stores reviewing |
| **W7** Feb 1–7 | Release | Answer review, release; weekly health check starts | Live in both stores |

Little slack: a late R1 moves W3 and everything after it by the same number of days.

## 7. Decisions

| # | Question | Decision (2026-12-19) |
|---|---|---|
| 1 | Privacy option for usage data | **B**: ask once, off by default, switch in Settings |
| 2 | Domain and accounts | **Open**, to confirm later (R1). Only the website needs the domain (2026-12-21) |
| 3 | Reply to users | **By email** from the admin portal |
| 4 | Feature requests | **Private**, owner only |
| 5 | Website stack | **Astro** |
| 6 | Extra features | **In:** remote config + force update, rating prompt, What's new, backup health signal, big-diary performance test. **Later:** the rest, listed in `docs/phase3_plan.md` |
| 7 | Repo layout | **Workspace**: `mobile/`, `backend/`, `admin/`, `web/`; docs and agents at the root |
| 8 | Admin portal hosting (2026-12-21) | **Local only**: runs on the owner's computer against production D1/R2 via Wrangler remote bindings; not deployed, no Cloudflare Access |
