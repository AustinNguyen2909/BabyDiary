# BabyDiary: Phase 3 Plan (online + premium)

Scope: automatic cloud backup, partner co-editing, a view-only link for grandparents, and the subscription that pays for them. Starts after Phase 2 (`docs/phase2_plan.md`) has shipped.

**Promises that do not change**
- The app still works fully offline and without an account. Going online is a choice.
- Nothing that was free becomes paid: every Phase 1 and 2 feature, plus export and restore.
- Safety information is never paid: vaccine schedules, reminders, health content.
- No ads and no selling or sharing of data for marketing.
- If someone stops paying, their diary on the phone keeps working in full.

## Go / no-go before building

A server brings monthly cost, support, and responsibility for children's health data. Check demand first:
1. Talk to 10 to 15 parents who use the app. Ask what they do today for backup and sharing, and what they already pay for.
2. Continue if most would pay for backup or partner sharing at about the proposed price.
3. Complete the legal review (see "Privacy and store rules").

## What is free and what is paid

**BabyDiary Plus**: one subscription per family. The person who pays unlocks it for everyone they invite; partners and grandparents never pay.

| | Free | Plus |
|---|---|---|
| Everything from Phases 1 and 2 | ✅ | ✅ |
| Vaccine schedule updates over the internet | ✅ | ✅ |
| Automatic cloud backup, and use on several devices | | ✅ |
| Partner co-editing | | ✅ |
| Grandparent link | 1 link, last 30 days of shared memories | Unlimited links, all shared memories |
| Grandparent hearts | ✅ | ✅ |
| Video clips in backup and sharing | | ✅ (with a storage limit) |

The free link is deliberate: grandparents seeing it is how other families hear about the app.

**Starting price to test: $4.99/month or $34.99/year**, with a lower local price in Vietnam.

| App | Monthly | Yearly |
|---|---|---|
| The Days We Keep (Essentials) | $4.99 | $34.99 |
| FamilyAlbum (Premium Family) | $5.99 | $59 |
| BabyPage | $7.99 | $44.99 |
| Tinybeans+ | $7.99 | $74.99 |

These come from store listings and help pages found on 2026-12-16 and vary by country; recheck before launch. FamilyAlbum gives unlimited photo storage free, so storage alone is a weak selling point. Sell "never lose it, and keep it together with your partner".

## Other online features considered

| Idea | Value | Cost / risk | Verdict |
|---|---|---|---|
| **Video clips** (up to 60 s) | High: first laugh, first steps | Largest storage cost by far; needs a limit | **Plus**, 3D |
| **Weekly email to grandparents** with new shared photos | High: no app or link to remember | Low cost; photos leave our control once emailed | **Plus**, 3E |
| **New-memory notification** for family | Medium | Needs push setup | Free for family, 3E. Apple forbids charging for push itself |
| **Searchable voice notes** (speech to text) | Medium: makes old recordings findable | Per-minute cost; audio goes to a provider unless done on the phone | **Plus**, 3E. Try on-phone first; if that works, make it free |
| **Monthly recap** written by AI from the month's entries | Medium | Sends notes to an AI provider, so needs explicit consent each family can refuse; can get facts wrong | **Plus experiment**, 3E. Always editable, never automatic |
| **Diary in a web browser**, with upload from a computer | Medium | A second full client to maintain | Later, if asked for |
| **Printed photo book by post** | High for keepsakes | Printing partner, refunds, shipping. Physical goods cannot use in-app purchase | Later, as a one-off sale |
| **Temporary link for a doctor** | Low: the Phase 2 doctor screen covers it | Health data on a public link | No |
| **AI health questions** | Looks attractive; Huckleberry sells an AI parenting chat | Wrong answers about babies are dangerous | **No** |
| **Letters delivered in 18 years** | Emotional | A promise we may not be around to keep | No online version; a local letter feature is fine |

## How it is built

**One sync system, not three features.** If each change goes to the server and back, then:
- one person with one phone = automatic backup,
- two people = co-editing,
- a read-only web page on the same data = the grandparent link.

| Part | Choice | Why |
|---|---|---|
| Login, database, server code | Supabase | Postgres with per-row access rules; from $25/month |
| Photos, audio, video | Cloudflare R2 | No charge for downloads, which matters when a whole family views photos |
| Subscriptions | RevenueCat (`react-native-purchases`) | Listed in the Expo docs; tells our server who has paid on both stores |
| Grandparent page | One small web page | No app install |

**On the phone:** SQLite stays the main copy and screens keep reading from it. Sync runs in the background and never blocks saving.

- Synced rows get `updated_at` and `deleted_at`. Media keeps its UUID file name and is never edited, so files cannot conflict.
- If both parents edit the same entry, the later edit wins and the earlier text is kept for 30 days.
- **Sync alone is not a backup**: a deletion syncs too. Deleted items stay recoverable for 30 days.
- Original photos download on demand on a second device, so a new phone is usable straight away.

**Storage cost:** 5,000 photos at about 0.7 MB (assumed, to be measured) is 3.5 GB, or about $0.07 a month on R2 at the $0.0185/GB rate that applies from January 2027. Video changes this completely, hence the limit.

## Build order

| Step | What ships | Size | Finished when |
|---|---|---|---|
| **3.0 Spike + legal** | A throwaway sync test comparing our own simple sync with PowerSync; legal answers | M | The sync approach is chosen and the legal review supports the privacy model |
| **3A Account + backup** | Optional sign-in, upload of the existing diary, restore on a new phone, 30-day trash, delete account | L | Wipe a phone, sign in on another, and get everything back. Airplane mode for a week, then a clean sync |
| **3B Plus** | Paywall, restore purchase, family access, what happens on expiry | M | Buy, renew, cancel, refund and expire all tested in both stores' test modes |
| **3C Partner** | Invite by link, shared babies, remove a person, leave a family | L | Both phones edit offline, reconnect, and lose nothing |
| **3D Grandparents + video** | Per-entry "share with family", the link, hearts, video capture and upload | L | A revoked link stops working at once; a private entry can never be opened through it |
| **3E Extras** | Weekly email first, then the others by demand | S to M each | Judged one at a time |

3A runs as a free beta before 3B is switched on. Never charge for a backup that has not been proven to restore.

**PowerSync** is a ready-made sync service from $49/month for production use. Our own sync is likely enough for two writers and mostly new entries, but the spike decides; it must also show how much of `db.ts` each option would change.

**Details that are easy to get wrong**
- **Sharing is off by default.** Existing entries stay private until a parent shares them. Vaccine, health log, food and growth data never appear on the grandparent link.
- **The link:** long random address, hidden from search engines, revocable, with an optional PIN.
- **Separation:** removing a parent stops future sync but keeps the copy already on their phone. Two parents in dispute is a real support case; write the policy before 3C.
- **When Plus ends:** syncing stops and the cloud copy is kept for 90 days with reminders by email, then deleted. Downloading it stays possible throughout.
- **Local-only users** see no account prompts beyond one Settings row and the existing backup card.

## Deferred from the pre-release plan (decide later)

Proposed in `docs/prerelease_plan.md` section 4 on 2026-12-19 and held back for a decision here.

| # | Idea | Why it helps | Cost | Notes |
|---|---|---|---|---|
| 2 | **EAS Update** for JavaScript fixes, with a rollback channel | Fix a crash in hours instead of waiting for store review | S | Native changes still need a store build; decide before the first paid release |
| 7 | **Public roadmap / feature voting** on the website | Users see they were heard; shows what Plus should include | M | Feature requests are private by decision (2026-12-19); only if that changes |
| 8 | **Beta group** (TestFlight + Play closed testing), "Join beta" link in the app | Catches problems on more phones before a public release | S | Useful before 3A and 3B |
| 9 | **One-time in-app survey** (NPS + "would you pay for backup or sharing?") | Feeds the go / no-go above | S | Needs the feedback API (R3); 2 to 4 weeks after launch |
| 10 | **Home-screen widget** (today's memory, quick add) | Brings users back daily | L | Native code (iOS WidgetKit, Android Glance) through a config plugin |

## Moved from the pre-release plan (2026-12-24)

The first release uses an app page on the owner's portfolio site (`https://ttl-apps.com/apps/colly`). Moved here, to build with or after 3A:

- **Own domain and website** (pre-release R2.2–R2.5): the Astro site in `web/` (R2.1 skeleton built 2026-12-21: tokens, layout, six-language routing with `hreflang`), home, features, press kit, Smart App Banner, Cloudflare Pages, Web Analytics, Search Console and Bing. Plan and SEO notes: `docs/prerelease_plan.md` §5. When it goes live, redirect the portfolio page's privacy and support URLs so store listings keep working.
- **Web report form** posting to `POST /v1/reports` with Turnstile (the API side is built: CORS from `ALLOWED_ORIGINS`, Turnstile when an `Origin` is sent).
- **Blog** (pre-release R10): first 6 posts, EN then vi; health topics need clinical review first.

## Phase 4 (after monetization)

- **Move `backend/` and `admin/` from Wrangler to the `cf` CLI** (decided 2026-12-24). Cloudflare's `cf` 1.0 shipped 2026-12-08, and Wrangler gets 18 months of maintenance after its final major version, so there is no rush. Steps: `cf migrate --dry-run`, `cf migrate`, resolve the `TODO(@cloudflare)` items, update npm scripts and tests, `cf auth login`, `cf deploy --dry-run` before the first real deploy, then delete `wrangler.jsonc`.

## Privacy and store rules

| Rule | What it means for us |
|---|---|
| Apple 5.1.3: personal health information may not be stored in iCloud | Do not build "back up to your own iCloud". This replaces that idea in `feature_list.md` |
| Apple 4.10: iCloud storage and push cannot be sold | Plus must sell our own service |
| Apple 5.1.1(v), and the Google Play equivalent | Delete the account inside the app. Google also needs a web link |
| Apple 4.8: Google sign-in needs a privacy-friendly alternative | Offer Sign in with Apple and an email code as well |
| Apple 3.1.2(c): say clearly what the price includes | State the storage and video limits on the paywall |
| Apple 5.1.2(i): explicit permission before sharing data with third-party AI | A separate consent screen for recap and transcription |
| Google Play health apps declaration | Required form, plus a privacy policy |

**Legal review needed** for each launch country: consent for children's and health data (GDPR in Europe and the UK, COPPA in the US, Vietnam's data protection law), where data is stored, and breach duties. Keep online features off in mainland China until a separate review; Simplified Chinese users still get the full local app.

## Decisions

1 to 3 agreed 2026-12-16. 4 and 5 still need a country and a person, before 3B and 3A's public release.

| # | Question | Decision |
|---|---|---|
| 1 | Can our server read the diary, or is it end-to-end encrypted? | **Readable, encrypted in transit and at rest, with tight access.** With end-to-end encryption a lost key means lost memories, which is the very risk we are solving, and the web link and emails get much harder. The cost: we must protect it well and say plainly that we hold it. **Hardest choice to reverse; the legal review must confirm it** |
| 2 | Is the grandparent link partly free? | **Yes**, one link with 30 days |
| 3 | Is there a lifetime purchase? | **No.** Storage costs recur every year |
| 4 | Where do we launch Plus first? | **One or two countries**, chosen after the legal review |
| 5 | Who answers support and handles a data incident? | Needs a named person before 3A leaves beta |

## What to measure
Use server and store data, plus the opt-in analytics from `docs/prerelease_plan.md` (option B: off until the user agrees, never diary content, no advertising ID).
- Share of backups that restore fully in weekly automated tests. Anything under 100% stops new work.
- Families with a second person active after 30 days.
- Trial to paid, and yearly renewal.
- Storage cost per paying family.

## Sources
[Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/) · [Google Play account deletion](https://support.google.com/googleplay/android-developer/answer/13327111) · [Google Play health apps](https://support.google.com/googleplay/android-developer/answer/14738291) · [Expo in-app purchases](https://docs.expo.dev/guides/in-app-purchases/) · [Supabase pricing](https://supabase.com/pricing) · [R2 pricing](https://developers.cloudflare.com/r2/pricing/) · [PowerSync pricing](https://powersync.com/pricing)
Prices: [The Days We Keep](https://apps.apple.com/app/id6755585543) · [FamilyAlbum](https://help.family-album.com/hc/en-us/articles/360038264494-What-is-FamilyAlbum-Premium) · [BabyPage](https://apps.apple.com/us/app/id1362796822) · [Tinybeans+](https://tinybeans.helpscoutdocs.com/article/22-how-much-is-a-tinybeans-premium-subscription) · [Huckleberry](https://apps.apple.com/us/app/huckleberry-baby-child/id1169136078)
