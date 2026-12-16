# Baby Development & Memory Diary App — Product Specification & Content Guidelines

## 1. Market Research & Parent Sentiment

### Core Market Gap
Parents currently stitch together multiple fragmented apps:
* **Routine/care trackers** (*Huckleberry, Baby Tracker, Nara Baby*) — heavy on timers and daily logs.
* **Developmental leap apps** (*The Wonder Weeks*) — focused on mental leaps, often rigid or polarizing.
* **Vaccine/health trackers** — utilitarian, rarely integrated with daily context.
* **Photo & memory journals** — detached from developmental milestones and age context.

**Opportunity:** Combine an **automatic, birth-date-driven Home dashboard** ("what matters right now") with a **fast, low-friction memory and health Calendar** in one calm companion app.

### Key Insights from Parenting Forums & Reviews (`r/NewParents`, `r/beyondthebump`, App Stores)
1. **Data-Tracking Fatigue & Anxiety:** Many parents burn out on logging every feed, diaper, and wake window, noting that strict timers make them feel like they are *"parenting the charts"* instead of their baby. Positioning the Home view around **gentle awareness rather than timers or scores** is a strong differentiator.
2. **Skepticism Around Strict "Wonder Weeks":** While many parents appreciate knowing why a baby is suddenly clingy or fussy, others criticize rigid leap calendars as unscientific. Framing developmental phases as **optional, flexible windows** (*"some babies show extra clinginess or new skills around this time"*) serves fans without alienating skeptics.
3. **Paywall Backlash & Data Ownership Trust:** Parents strongly resent apps that lock basic logging or historical memories behind sudden recurring subscriptions. Offline-first reliability, transparent pricing, and one-tap data/photo export build immediate trust.
4. **Long-Term Retention via Memories:** Routine timers lose relevance once sleep and feeding stabilize, whereas a **dated photo/milestone/vaccine calendar** remains valuable for years.

### High-Value Companion Features Requested by Parents
* **Local/Country Vaccine Schedule + Record Upload:** Country-matched immunization timelines, advance reminders, dose/batch notes, and photo attachment for physical vaccination booklets.
* **Milestone & "Firsts" Tags:** Quick tags (*First smile, Rolled over, First solid food, First word*) to filter highlights later.
* **Growth & Health Snapshots (Phase 2):** Weight/length/head circumference curves plus quick notes/photos for rashes or fevers before pediatrician visits.
* **Co-Caregiver Access (Phase 3):** Partner read/write sharing and read-only grandparent views.
* **Keepsake Export:** Clean ZIP/JSON/photo backup (MVP) and printable PDF memory book (Phase 3).

---

## 2. Phased MVP Feature Roadmap

| Phase | Goal | Core Features Included | Intentionally Deferred (Post-MVP) |
| :--- | :--- | :--- | :--- |
| **Phase 1: Core MVP** (Weeks 1–6) | Validate daily habit and emotional retention with minimal friction. | • **One-time baby profile:** Name, actual birth date, optional due date (for adjusted age), and country/region.<br>• **Home "Today" screen:** Exact age readout (weeks/months), optional developmental leap/phase indicator, upcoming vaccine card, and 2–3 age-specific focus tips.<br>• **Calendar & Diary:** Monthly grid with photo/note indicators, day view, fast entry (1–5 photos + short text note + optional milestone tag), and vaccine completion check-off.<br>• **Local backup / JSON + photo export:** Peace-of-mind data export. | • Feed/diaper/sleep timers<br>• Partner real-time sync<br>• Social feeds or forums<br>• AI chat assistants |
| **Phase 2: Trust & Health Utility** (Weeks 7–10) | Deepen medical usefulness before doctor visits. | • **Vaccine card enhancements:** Batch/lot notes, post-vaccine symptom log, photo attachment for physical immunization booklet, and push reminders (7 days and 1 day prior).<br>• **Growth tracker:** Weight, length, and head circumference plotted on WHO growth curves.<br>• **Doctor visit prep view:** Auto-summary of recent growth, vaccines, and flagged parent notes. | • Wearable/smart scale integrations<br>• Multi-child switching |
| **Phase 3: Sharing & Keepsakes** (Weeks 11–14) | Drive word-of-mouth and long-term monetization. | • **Co-caregiver invite:** Read/write access for a partner, plus read-only view for grandparents.<br>• **Milestone highlight reel:** Filter calendar entries by tags (*First smile, Solids, Words*).<br>• **Keepsake PDF / Year-1 book export:** Clean printable layout of monthly milestones and photos. | • Physical photo book printing fulfillment<br>• Custom regional schedules beyond top launch markets |

---

## 3. Core Screen Flow & UX Guardrails

Navigation uses **two primary bottom tabs** (**Home** and **Calendar**), a central **Quick Add (+)** action, and a top-right **Profile/Settings** icon.

### A. First-Time Onboarding Flow (< 30 Seconds)
1. **Welcome Screen:** Single value proposition (*"Know what matters for your baby today, and keep every memory in one place."*) + **Get Started**.
2. **Baby Setup Screen:**
   * Baby's name or nickname (required)
   * Actual birth date (required)
   * Estimated due date (optional — enables adjusted-age toggle if born $\ge 3$ weeks early/late)
   * Country/Region (auto-detected from device locale, editable — sets baseline immunization schedule)
3. **Module Preferences (Optional Toggle):** Toggle *Developmental Leap Windows* ON/OFF immediately.
4. **Direct Entry:** Lands straight on the **Home** dashboard without requiring cloud account sign-up.

### B. Home Screen ("Today" Dashboard)
Ordered from immediate medical awareness to gentle daily context:
1. **Header Bar:** Baby's name + exact age pill (e.g., *"Maya • 14 weeks, 3 days"* — tap to toggle between chronological weeks/months and adjusted age) + Settings icon.
2. **Upcoming Vaccine Banner (Conditional):** Appears only when a scheduled vaccine is due within 14 days or overdue. Shows vaccine name(s), recommended age window, and a one-tap **Log Done** button.
3. **Current Phase & Leap Card (Optional Module):** Gentle, non-alarmist summary of the current developmental window with an expandable drawer for *"What you might notice"* and *"Simple ways to support"*.
4. **What to Pay Attention to Right Now (2–3 Actionable Cards):**
   * *Safety & Care Shift* (e.g., rolling readiness / swaddle transition)
   * *Play & Connection Idea* (low-prep activity matched to current motor/sensory stage)
   * *Health & Routine Note* (upcoming checkup or feeding transition)
5. **"Recent Memory" Strip:** Displays the latest photo/note from the calendar with a **+ Add Today's Note** shortcut.

### C. Calendar & Diary Flow
1. **Monthly Calendar Grid:**
   * Displays mini photo thumbnails or color-coded dots (**Milestone**, **Vaccine/Health**, **Diary Note**).
   * Top filter chips: `All` | `Milestones` | `Vaccines & Health` | `Photos`.
2. **Day Detail Sheet (Tapping Any Date):**
   * Shows the baby's exact age on that historical date (e.g., *"October 12 • Maya was 6 weeks, 2 days old"*).
   * Lists chronological entries for that day + anchored **+ Add Entry** button.
3. **Quick-Log Composer (Tapping `+`):**
   * Single-screen modal defaulting to today's date (editable).
   * Photo picker (1–5 photos), quick note field, and one-tap category chips (`Diary`, `Milestone`, `Vaccine`, `Growth / Health`).

### UX Guardrails
* **Offline-First Storage:** All dashboard content, vaccine timelines, and diary entries work with zero internet connection.
* **Zero Guilt Design:** Never display broken streaks, missed-day warnings, or red exclamation badges for diary entries. Reserve alert colors strictly for upcoming medical/vaccine windows.

---

## 4. Phase 1 MVP User Stories & Acceptance Criteria

### Epic 1: Onboarding & Baby Profile Setup

#### Story 1.1: Initial Baby Profile Creation
* **As a** new parent opening the app for the first time, **I want** to enter my baby's name, birth date, optional due date, and region in one short step, **so that** the app automatically calculates my baby's developmental stage and local immunization timeline.
* **Acceptance Criteria:**
  * **Given** I am on the onboarding screen, **When** baby's name or actual birth date is blank, **Then** the "Continue" button remains disabled with inline required-field validation.
  * **Given** I select a birth date in the future, **Then** submission is blocked with a prompt to choose today or an earlier date.
  * **Given** I enter an estimated due date differing from the birth date by $\ge 3$ weeks, **Then** both dates are saved and the "Adjusted Age" calculation toggle is enabled.
  * **Given** I complete setup and tap "Continue," **Then** I land directly on the Home dashboard within 1 second without mandatory account creation.

#### Story 1.2: Module Preferences & Profile Editing
* **As a** parent with preferences about developmental tracking, **I want** to toggle developmental leap windows on/off and edit profile details later, **so that** the Home screen reflects only guidance I find helpful.
* **Acceptance Criteria:**
  * **Given** I toggle "Show Developmental Leap Windows" off in onboarding or Settings, **Then** the leap card is hidden on Home while vaccine and focus cards remain visible.
  * **Given** I edit the birth date or region in Settings and save, **Then** age readouts, developmental phase cards, and vaccine schedules recalculate immediately.

### Epic 2: Home "Today" Dashboard

#### Story 2.1: Exact Age & Adjusted Age Readout
* **As a** parent checking the app throughout the week, **I want** to see my baby's exact current age in the header, **so that** I always know her exact age in weeks or months.
* **Acceptance Criteria:**
  * **Given** I open Home, **Then** the header shows the baby's name and exact chronological age (e.g., *"14 weeks, 3 days"* under 12 months; *"13 months, 2 weeks"* thereafter).
  * **Given** an estimated due date was provided, **When** I tap the age pill, **Then** it toggles between **Chronological Age** and **Adjusted Age** (clamped at 0 days prior to due date).

#### Story 2.2: Conditional Upcoming Vaccine Banner
* **As a** busy parent managing appointments, **I want** an alert banner when a recommended vaccine is due soon or overdue, **so that** I do not miss an immunization window.
* **Acceptance Criteria:**
  * **Given** a baseline scheduled vaccine is due within 14 days (or past due and unmarked), **When** I open Home, **Then** an Upcoming Vaccine Banner displays vaccine name(s) and target age window.
  * **Given** no vaccine is due within 14 days and none are overdue, **Then** the banner is hidden.
  * **Given** I tap **Log Done**, **Then** a quick-confirm sheet opens defaulting to today's date (editable); saving marks the vaccine complete, logs it to the Calendar, and dismisses the banner.

#### Story 2.3: Developmental Phase & Optional Leap Card
* **As a** parent wondering why my baby is suddenly fussy or learning new skills, **I want** a calm summary of her current developmental phase, **so that** I understand what she is experiencing without anxiety.
* **Acceptance Criteria:**
  * **Given** "Show Developmental Leap Windows" is enabled, **When** I view Home, **Then** the Phase Card displays the week's theme using non-alarmist framing.
  * **Given** I tap **What you might notice / Simple ways to support**, **Then** it expands inline to display 2–3 observable cues and 2–3 soothing or play ideas.
  * **Given** I view the card across any week, **Then** zero red warning icons, countdown timers, or "behind schedule" labels appear.

#### Story 2.4: Age-Specific "What to Pay Attention To" Cards
* **As a** parent navigating fast-changing infant stages, **I want** 2–3 concise cards highlighting timely safety shifts, play ideas, and care transitions for my baby's current week, **so that** I know what to prepare for next.
* **Acceptance Criteria:**
  * **Given** my baby's calculated age in weeks, **When** Home loads, **Then** it renders 2–3 curated, age-matched cards under **Safety & Care Shift**, **Play & Connection**, or **Health & Routine**.
  * **Given** I tap a card, **Then** I can read the full tip and optionally dismiss it for the remainder of that week.

### Epic 3: Calendar & Fast Memory Diary

#### Story 3.1: Monthly Calendar Overview & Filtering
* **As a** parent reviewing my baby's growth, **I want** a monthly calendar showing indicators for photos, notes, milestones, and vaccines, **so that** I can browse memories at a glance.
* **Acceptance Criteria:**
  * **Given** I open the Calendar tab, **Then** dates with entries display mini photo thumbnails or color-coded dots (**Milestone**, **Vaccine/Health**, **Diary**).
  * **Given** I select a filter chip (`All`, `Milestones`, `Vaccines & Health`, `Photos`), **Then** calendar indicators update to highlight matching dates only.
  * **Given** a date has no entries, **Then** it renders cleanly with no missed-day warnings or broken-streak icons.

#### Story 3.2: Day Detail View with Historical Age Context
* **As a** parent reviewing past memories, **I want** to tap any calendar date to see all entries from that day alongside my baby's exact age at that time, **so that** every memory has developmental context.
* **Acceptance Criteria:**
  * **Given** I tap any date on or after the birth date, **When** Day Detail opens, **Then** the header shows the date and exact historical age (e.g., *"October 12 • Maya was 6 weeks, 2 days old"*).
  * **Given** entries exist for that date, **Then** they display chronologically with photo previews, text notes, milestone tags, vaccine status, and edit/delete actions.
  * **Given** I tap **+ Add Entry**, **Then** the Quick-Log Composer opens pre-filled with that date.

#### Story 3.3: Fast Quick-Log Composer (Photos, Notes & Tags)
* **As a** tired parent holding a baby one-handed, **I want** to log a photo, note, or milestone tag in under 15 seconds, **so that** capturing memories feels effortless.
* **Acceptance Criteria:**
  * **Given** I tap **+**, **When** the Quick-Log Composer opens, **Then** the date defaults to today (editable) and the note field is ready for input.
  * **Given** I select 1–5 photos, **Then** thumbnails display immediately and compress locally in the background without blocking UI interaction.
  * **Given** I tap the **Milestone** chip, **Then** one-tap preset tags (*First Smile, Rolled Over, First Solid Food, First Word, Custom*) appear.
  * **Given** I enter at least one photo, note, or tag and tap **Save**, **Then** the entry saves locally within 500ms and returns to the previous screen.

### Epic 4: Offline Reliability & Local Data Export

#### Story 4.1: Offline-First Operation
* **As a** parent logging notes in clinics or airplane mode, **I want** all dashboard content, vaccine schedules, and diary logging to work offline, **so that** poor connectivity never blocks me.
* **Acceptance Criteria:**
  * **Given** the device has no internet connection, **When** I browse Home, view Calendar entries, or create/edit/delete entries with photos, **Then** all actions succeed with zero network error prompts.

#### Story 4.2: Local Backup & Data Export
* **As a** parent storing irreplaceable photos and health notes, **I want** to export a complete backup of my entries, vaccine logs, and photos, **so that** I own my data.
* **Acceptance Criteria:**
  * **Given** I tap **Export Baby Data** in Settings, **Then** the app packages all diary entries, milestone tags, and vaccine records (JSON/CSV) alongside photos into a single ZIP archive and opens the native OS share sheet.

---

## 5. Age-by-Week Content Guidelines & Editorial Framework

To maintain trust and stand apart from anxiety-inducing parenting apps, every piece of weekly content on the Home screen should follow strict editorial rules and a standardized JSON/CMS schema.

### A. Editorial Voice & Tone Rules
1. **Reassuring, Never Prescriptive:** Use phrases like *"Many babies begin..."*, *"You might notice..."*, and *"A typical window for..."* instead of *"Your baby must..."* or *"By week X your baby should..."*.
2. **Range-Based Expectations:** Always normalize variation. Remind parents that healthy babies hit skills weeks earlier or later than averages, and highlight when to casually mention something at a routine pediatrician visit rather than triggering panic.
3. **Actionable & Low-Prep:** Play and soothing suggestions must require **zero special toys**—focus on voice, eye contact, floor time, household items, and skin-to-skin contact.
4. **Scannable Formatting for Tired Eyes:**
   * Card titles: $\le 6$ words.
   * Card summary preview: $\le 140$ characters (2 lines max on mobile).
   * Expanded detail: 2–3 short bullet points ($\le 15$ words each).
5. **Medical Disclaimer Boundary:** Distinguish clearly between general parenting/play tips and official national immunization schedules. Never give dosage advice or diagnose symptoms.

### B. Weekly Content Data Schema (Per Age Week `0` to `104`)

Each week record in the local content bundle maps to the user's calculated age (`chronological_week` or `adjusted_week` when leap toggle is active):

```json
{
  "week_number": 8,
  "age_label": "Week 8 (2 Months)",
  "developmental_phase": {
    "is_leap_window": true,
    "leap_title": "Discovering Patterns & Senses",
    "calm_summary": "Your baby is noticing shapes, light contrasts, and voices more vividly—which can make the world feel exciting or briefly overwhelming.",
    "what_you_might_notice": [
      "More frequent social smiles and early cooing sounds",
      "Extra clinginess or shorter naps as sensory awareness jumps",
      "Staring intently at faces, ceiling fans, or high-contrast edges"
    ],
    "ways_to_support": [
      "Pause during 'conversations' to let your baby coos back",
      "Offer calm, dim wind-down time before naps if overstimulated",
      "Hold objects 8–12 inches away and move them slowly side to side"
    ]
  },
  "focus_cards": [
    {
      "category": "health_routine",
      "title": "2-Month Checkup & Vaccines Ahead",
      "preview": "Most regions schedule routine 2-month immunizations and a growth check around now.",
      "detail": "Jot down any feeding, spit-up, or sleep questions in your diary now so you have them handy at the clinic."
    },
    {
      "category": "play_connection",
      "title": "Build Short Tummy-Time Mini-Sessions",
      "preview": "Aim for 3–5 minutes on a firm mat after diaper changes while alert.",
      "detail": "Get down at eye level or place a baby-safe mirror nearby to encourage neck and shoulder strength."
    },
    {
      "category": "safety_care",
      "title": "Check Swaddle & Sleep Space Safety",
      "preview": "Keep the crib completely clear of loose blankets, pillows, or bumpers.",
      "detail": "Always place your baby on their back to sleep on a firm, flat mattress."
    }
  ]
}
```

### C. Sample Milestone & Focus Arc (Weeks 1–52 Reference Matrix)

| Age Window | Developmental Theme (Leap / Phase Card) | Safety & Care Shift Focus | Play & Connection Focus | Health & Routine Focus |
| :--- | :--- | :--- | :--- | :--- |
| **Weeks 1–3** | **Adjusting to the Outside World:** Focus on warmth, feeding rhythm, and recognizing your voice/scent. | Safe back-sleeping setup; umbilical cord and newborn skin care. | Skin-to-skin contact; slow face-to-face talking 8–10 inches away. | Tracking wet/dirty diapers & weight regain at newborn checkup. |
| **Weeks 4–5** | **First Sensory Awakening:** Longer alert windows, early tears, and stronger focus on faces. | Car seat harness fit check as newborn curl relaxes. | Gentle tummy time on caregiver's chest; high-contrast black/white cards. | 1-month checkup prep; recognizing early hunger vs. tiredness cues. |
| **Weeks 6–9** | **Social Smiles & Patterns:** Real social smiles emerge alongside cooing and visual tracking. | Never leave baby unattended on elevated surfaces (beds/changing tables). | "Serve and return" cooing games; slow rattle tracking. | **2-month vaccine window**; soothing post-vaccine fussiness. |
| **Weeks 10–13** | **Smooth Movements & Curiosity:** Discovering hands, batting at toys, steadier head control. | **Rolling prep:** Watch for signs of rolling; prepare to transition arms out of swaddles. | Side-lying play; placing lightweight rattles in open hands. | Establishing a simple, repeatable 10-minute bedtime wind-down. |
| **Weeks 14–19** | **Cause, Effect & Rolling:** Reaching intentionally, laughing out loud, rolling front-to-back or back-to-front. | **Stop swaddling immediately** once rolling attempts start; lower crib mattress if needed. | Mirror play during tummy time; crinkle fabrics and gentle songs. | **4-month vaccine window**; navigating temporary sleep pattern shifts. |
| **Weeks 20–26** | **Exploring Distances & Sitting Prep:** Prop-sitting, transferring toys hand-to-hand, babbling consonants. | Baby-proofing preview: floor-level cord/small-object sweep; high-chair strap safety. | Supported sitting play; peek-a-boo to build early object permanence. | **6-month vaccines** & checking readiness signs for starting solid foods. |
| **Weeks 27–36** | **Movement & Separation Awareness:** Scooting, crawling, pincer grasp practice, and stranger wariness. | **Major baby-proofing:** Outlet covers, cabinet locks, anchored furniture, stair gates. | Container play (putting blocks in/out of cups); naming everyday objects. | Introducing varied solid textures and common allergens per pediatric guidance. |
| **Weeks 37–46** | **Pulling Up & Pointing:** Cruising along furniture, pointing to share interest, understanding simple words. | Lower crib mattress to lowest setting; keep hot drinks/cords off table edges. | Point-and-name picture books; clapping and waving games. | Transitioning toward 2 predictable daytime naps and cup-drinking practice. |
| **Weeks 47–52** | **First Steps & First Words:** Standing briefly solo, early words/gestures, strong toddler curiosity. | Review choking hazards as finger foods expand; re-check car seat height/weight limits. | Simple stacking blocks, push-walkers, and naming body parts during bath time. | **12-month checkup & vaccines**; transitioning from formula/bottles per doctor advice. |

### D. Content Production Workflow
1. **Pediatric & Localization Review:** Have a pediatric nurse or doctor review all health/safety cards before release, and separate medical immunization tables into region-specific JSON files (`US_CDC`, `UK_NHS`, `VN_MOH`, `AU_NIP`, `WHO_DEFAULT`) so schedule updates never require rewriting developmental tips.
2. **A/B Tone Testing with Beta Parents:** Test card copy with 10–15 parents across weeks 2–40 to flag any wording that feels overwhelming, guilt-inducing, or overly clinical.