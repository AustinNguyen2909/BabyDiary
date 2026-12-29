# Design System: BabyDiary — "Dusk & Lullaby"

> **Single Source of Truth** for all UI design and implementation (Expo / React Native). Every screen, modal, and component MUST consume semantic tokens from this system and work in all six token sets: **Dark ("Dusk")** and **Light ("Dawn")**, each in **orange**, **pink** and **light green**.
>
> **Interactive Visual Reference:** [`../docs/babydiary_dusk_lullaby_design_system_ui_component_kit.html`](../docs/babydiary_dusk_lullaby_design_system_ui_component_kit.html) — live dual-mode specimen of every token, button, form input, voice recorder state, Home card, calendar grid, day detail card, and modal. *(Follow the HTML kit for visual design; keep actual product copy faithful to `src/app/` and the product spec, e.g., vaccine reminders fire 7 days and 1 day before.)*

---

## 1. Visual Theme & Atmosphere

- **Design Personality:** Serene, intimate, low-stimulation nocturnal calm — crafted for tired parents holding a baby one-handed during 2 AM feeds, while staying warm, clean, and editorial in daylight.
- **Density:** *Daily App Balanced (4/10)* — generous breathing room, scannable cards for tired eyes, zero dashboard clutter.
- **Layout Variance:** *Calm Asymmetric Rhythm (4/10)* — clean vertical flow on mobile, varied card hierarchy (hero memory card vs. compact focus tips vs. inline alert banner), never monotonous identical blocks.
- **Motion Intensity:** *Restrained Organic (4/10)* — soft spring physics and subtle state transitions; zero loud celebrations or jarring bounces.
- **Emotional Guardrail (Zero-Guilt Design):** BabyDiary is a calm companion, never a strict tracker. Never show streaks, missed-day warnings, red alarm badges on diary items, or clinical "behind schedule" language.

---

## 2. Color Palette & Semantic Tokens

Both themes share the exact same **warm-plum neutral undertone** and **candlelit peach + moonlight sage** palette so switching between day and night feels seamless and never shifts between cool and warm grays.

### A. Core Surfaces, Text & Accents

| Semantic Token | Dark Mode — **Dusk** (Signature Default) | Light Mode — **Dawn** (Daylight) | Functional Role |
|---|---|---|---|
| `bg` | `#171524` *(Deep Plum-Indigo)* | `#F7F4F1` *(Warm Dawn Linen)* | Primary screen canvas. Never pure `#000000` or sterile `#FFFFFF`. |
| `surface` | `#221F34` *(Dusk Slate-Plum)* | `#FFFDFA` *(Soft Ivory Cloud)* | Standard cards, grouped containers, bottom sheet fill. |
| `surfaceAlt` | `#1C192C` *(Quiet Night Recess)* | `#EFEAE5` *(Warm Oat Recess)* | Text inputs, unselected chips, date pills, recessed wells. |
| `surfaceHigh` | `#2B2740` *(Moonlit Plum)* | `#FFFFFF` *(Pure Cloud)* | Elevated modals, active calendar day fill, floating tab bar fallback. |
| `border` | `#312D48` *(Luminous Dusk Hairline)* | `#E4DDD6` *(Soft Stone Hairline)* | 1px card outlines, input borders, subtle structural dividers. |
| `borderStrong` | `#443E63` *(Defined Plum Line)* | `#CFC5BC` *(Warm Clay Line)* | Focused inputs, outlined secondary controls. |
| `text` | `#ECE7F5` *(Warm Moonlit Off-White)* | `#252134` *(Deep Plum Charcoal)* | Primary headlines, body copy, active icons. (WCAG AAA contrast) |
| `textMuted` | `#A8A1BE` *(Soft Lavender-Ash)* | `#635D74` *(Dusk Slate)* | Subtitles, timestamps, descriptions, inactive icons. (WCAG AA+) |
| `textSubtle` | `#8D86A5` *(Quiet Dusk)* | `#857E96` *(Muted Mauve-Gray)* | Input placeholders, disabled calendar dates (with reduced opacity). |
| `primary` | `#EBB096` *(Candlelit Warm Peach)* | `#E49D83` *(Warm Terracotta Peach)* | Primary CTAs (`Save`, `Continue`, `+`), selected chips, active tab tint. |
| `onPrimary` | `#1E1826` *(Deep Plum Ink)* | `#252134` *(Deep Plum Charcoal)* | Text/icons on `primary` fills. (Dark: ~9.0:1, Light: ~7.0:1 AAA) |
| `primarySoft` | `rgba(235, 176, 150, 0.14)` | `rgba(217, 136, 107, 0.15)` | Subtle highlight pill fill, selected soft states, today cell tint. |
| `onPrimarySoft` | `#EBB096` | `#8A4630` | Text/icons on `primarySoft` fills (soft buttons). Never `primary` there. At least 4.5:1 on every surface. |
| `secondary` | `#8FB8A6` *(Moonlight Sage)* | `#6D9C89` *(Eucalyptus Sage)* | Calm secondary emphasis: age pill accent, voice note controls, developmental accents. |
| `secondarySoft` | `rgba(143, 184, 166, 0.15)` | `rgba(109, 156, 137, 0.14)` | Age pill background, secondary buttons (`Add photos`, `Play voice note`), phase eyebrow badge. |
| `onSecondarySoft` | `#CBE3D8` *(Pale Mint-Mist)* | `#2B4A3E` *(Deep Eucalyptus)* | High-contrast text/icons on `secondarySoft` backgrounds. |

### B. Vaccine Alert & Validation Tokens (Strictly Scoped)

| Semantic Token | Dark Mode — **Dusk** | Light Mode — **Dawn** | Functional Role |
|---|---|---|---|
| `alert` | `#E29564` *(Warm Candle Amber)* | `#C9703B` *(Warm Ochre Amber)* | **ONLY** for upcoming/overdue vaccine banners, vaccine due badges, and vaccine accents. Text on `alert` fill uses `#1E1826` (WCAG AA+ in both modes). |
| `alertSurface` | `#2B2026` *(Warm Ember Dusk)* | `#FDF2E9` *(Soft Apricot Tint)* | Background of the Upcoming Vaccine Banner on Home. |
| `alertBorder` | `rgba(226, 149, 100, 0.35)` | `rgba(201, 112, 59, 0.30)` | 1px border on the Vaccine Banner and vaccine icon badge. |
| `danger` | `#D97C75` *(Muted Rose Clay)* | `#B64E46` *(Terracotta Rose)* | Inline form validation hints, destructive actions (`Delete entry`), recording pulse dot. Never harsh `#FF0000`. |
| `dangerSoft` | `rgba(217, 124, 117, 0.14)` | `rgba(182, 78, 70, 0.10)` | Destructive button fill, error input tint, microphone-denied notice background. |
| `photoDimOpacity` | `0.14` (`rgba(23, 21, 36, 0.14)`) | `0` | Subtle dark-mode veil over baby photos to prevent 2 AM glare. |

### C. Category & Focus Micro-Tokens

Used strictly as subtle 8px calendar dots, eyebrow labels, and small tinted icon badges (never full-card neon fills):

| Category | Dark Mode — **Dusk** | Light Mode — **Dawn** | Usage |
|---|---|---|---|
| `catDiary` | `#B5A8E0` *(Dusk Lavender)* | `#7A6CB5` *(Muted Iris)* | Diary notes, `play_connection` focus card icon & badge |
| `catMilestone` | `#E8C27A` *(Starlight Gold)* | `#C48F2D` *(Warm Honey Gold)* | Milestone entries, milestone tags, `safety_care` focus card shield icon & badge (keeps amber strictly for vaccines) |
| `catVaccine` | `#E29564` *(Warm Candle Amber)* | `#C9703B` *(Warm Ochre Amber)* | Vaccine logs & scheduled vaccine calendar dot ONLY |
| `catHealth` | `#8FB8A6` *(Moonlight Sage)* | `#4E8B76` *(Calm Sage Teal)* | Health entries, `health_routine` focus card heart icon & badge |

### D. Primary colours

The user picks a mode (dark or light) and a primary colour (orange, pink, green): six token sets named `<mode>-<colour>`. Orange is the Dusk and Dawn tables above. **The `alert*` tokens follow the primary colour** (the vaccine banner matches the theme); `catVaccine` and the other category colours stay, so categories keep their meaning.

**Dark pink / dark green** are Dusk except:

| Semantic Token | Dark pink | Dark green |
|---|---|---|
| `primary` / `onPrimarySoft` | `#EFA3BC` | `#A9D8A0` |
| `primarySoft` | `rgba(239, 163, 188, 0.14)` | `rgba(169, 216, 160, 0.14)` |
| `alert` / `alertSurface` | `#E8829F` / `#2E2029` | `#86C27A` / `#1F2A26` |
| `alertBorder` / `alertWell` | `alert` at .35 / .16 | `alert` at .35 / .16 |

**Light pink / light green** have the roles below; the others (sage, danger, category, `onAlert`, switch thumb, shadow opacity) are Dawn's.

| Semantic Token | **Light green** |
|---|---|
| `bg` / `surface` / `surfaceAlt` / `surfaceHigh` | `#F4F7F2` / `#FDFFFC` / `#E8EFE5` / `#FFFFFF` |
| `border` / `borderStrong` | `#DAE4D6` / `#C0CFBB` |
| `text` / `textMuted` / `textSubtle` | `#22302A` / `#566459` / `#7A887D` |
| `primary` / `onPrimary` | `#9CCB8F` / `#22302A` |
| `primarySoft` / `onPrimarySoft` | `rgba(95, 158, 80, 0.16)` / `#33602A` |
| `alert` / `alertSurface` | `#5E9A4E` / `#EEF7EA` |
| `alertBorder` / `alertWell` | `alert` at .30 / .14 |
| `photoDim` | `rgba(34, 48, 42, 0)` |
| `scrim` / `scrimStrong` / `onScrim` | `rgba(34, 48, 42, 0.55)` / `rgba(34, 48, 42, 0.78)` / `#F4F7F2` |
| `shadow` | `#22302A` |

| Semantic Token | **Pink** |
|---|---|
| `bg` / `surface` / `surfaceAlt` / `surfaceHigh` | `#FBF4F6` / `#FFFCFD` / `#F5E9ED` / `#FFFFFF` |
| `border` / `borderStrong` | `#EBDCE2` / `#D9C2CC` |
| `text` / `textMuted` / `textSubtle` | `#2E2030` / `#6B5870` / `#8C7890` |
| `primary` / `onPrimary` | `#E58FAB` / `#2E2030` |
| `primarySoft` / `onPrimarySoft` | `rgba(214, 92, 132, 0.14)` / `#8E2F52` |
| `photoDim` | `rgba(46, 32, 48, 0)` |
| `scrim` / `scrimStrong` / `onScrim` | `rgba(46, 32, 48, 0.55)` / `rgba(46, 32, 48, 0.78)` / `#FBF4F6` |
| `alert` / `alertSurface` | `#D0648A` / `#FDEFF4` |
| `alertBorder` / `alertWell` | `alert` at .30 / .14 |
| `shadow` | `#2E2030` |

### Color Calibration Rules
1. **Single Primary Accent:** `primary` (Candlelit Warm Peach) drives primary actions. `secondary` (Moonlight Sage) is strictly calm/supportive.
2. **Strict Alert Isolation:** `alert` / `alertSurface` may ONLY appear on vaccine due/overdue UI — NEVER on diary entries, empty calendar days, or developmental phase cards.
3. **No Neon / No Oversaturation:** Every chromatic token stays below 75% saturation. Never add glowing drop shadows (`shadowColor` with bright colors) around dark-mode cards or buttons.
4. **No Pure Black or Clinical White:** Never use `#000000`. Avoid harsh `#FFFFFF` on dark screens (always use `#ECE7F5` off-white to prevent halation at 2 AM).

---

## 3. Typography Rules

- **Primary Typeface (Display & Body):** **Plus Jakarta Sans** (loaded via `expo-font`; fallback to system `SF Pro Rounded` on iOS / `Roboto` on Android until font assets are bundled). Warm geometric curves, open apertures, effortlessly legible for tired eyes.
- **Numeric Precision:** Apply `fontVariant: ["tabular-nums"]` to all timers (`0:18`), countdowns (`5 days`), calendar day numbers, and ages so numbers never jitter.
- **Dynamic Type:** Respect OS font scaling (`allowFontScaling` remains enabled; never lock fixed small heights on text containers — always use `minHeight`).
- **Line Width & Readability:** Keep body lines comfortable (≤ 65 characters). Card titles ≤ 6 words; summary previews ≤ 2 lines.

### Mobile Type Scale

| Role | Size | Weight | Line Height | Letter Spacing | Color Token | Usage |
|---|---|---|---|---|---|---|
| `display` | `28px` | `700` (Bold) | `34px` | `-0.5px` | `text` | Baby's name on Home, screen headers (`Welcome`, `Settings`) |
| `title` | `22px` | `700` (Bold) | `28px` | `-0.3px` | `text` | Modal titles (`New entry`, `Log vaccines done`), Month title, Day date |
| `section` | `18px` | `700` (Bold) | `24px` | `-0.2px` | `text` | Section headings (`What to pay attention to`) |
| `cardTitle` | `17px` | `600` (SemiBold) | `23px` | `-0.1px` | `text` | Card titles (Phase title, Focus card title, Vaccine banner title) |
| `body` | `16px` | `400` (Regular) | `23px` | `0px` | `text` | Diary notes, tip previews/details, form inputs, list items |
| `bodyMedium` | `16px` | `600` (SemiBold) | `22px` | `0px` | `text` | Button labels, form labels, expandable row links |
| `caption` | `14px` | `500` (Medium) | `19px` | `0px` | `textMuted` | Subtitles, historical age, filter chips, entry timestamps |
| `eyebrow` | `12px` | `700` (Bold) | `16px` | `+0.8px` | `textMuted` / category | Uppercase card kickers (`WEEK 14 · PHASE`, `SAFETY`, `MILESTONE`) |

- **Banned Fonts:** `Inter`, generic serifs (`Times New Roman`, `Georgia`, `Garamond`, `Palatino`), script/handwriting fonts in functional UI.

---

## 4. Layout, Spacing, Radii & Elevation

### Spacing Scale (4px Base Grid)
- `xs`: `4px` — tight inline icon-to-text gaps, eyebrow-to-title spacing
- `sm`: `8px` — chip gaps, photo thumbnail gaps, compact stack gaps
- `md`: `12px` — internal card row spacing, form field label-to-input gap
- `lg`: `16px` — standard card padding, gap between stacked cards
- `xl`: `20px` — horizontal screen padding (`paddingHorizontal: 20`)
- `2xl`: `24px` — vertical section separation (`marginTop: 24`)
- `3xl`: `32px` — bottom scroll breathing room (plus `useSafeAreaInsets().bottom`)

### Corner Radii
- `sm`: `12px` — calendar day cells, small photo frames
- `md`: `16px` — recessed text inputs, photo thumbnails (`88×88`), voice note bar, date containers
- `lg`: `22px` — standard content cards, vaccine banner, calendar grid container, recent memory card
- `xl`: `28px` — elevated modals (`Log Vaccine`, `Onboarding` cards), bottom sheets
- `pill`: `9999px` — primary/secondary buttons, floating bottom tab bar, age pill, filter chips, voice player pill, circular icon buttons & FAB

### Touch Targets & Ergonomics (One-Handed Baby Hold)
- **Minimum Tap Target:** `48px` height for all primary buttons, form inputs, chips, and toggle rows; `44px × 44px` absolute minimum for icon buttons (with `hitSlop={8}` where compact).
- **Bottom-Third Reach:** Keep primary capture (`+` tab bar button, `Save`, `+ Add today's note`, `+ Add to this day`) anchored in or near the bottom third of the viewport.
- **Safe Areas:** Always pad top and bottom with `useSafeAreaInsets()`. Never overlap notch/Dynamic Island or home indicator.
- **No Overlapping Zones:** Text must never sit raw over un-scrimmed photos. If overlaying a date/badge on a photo, use a soft dark gradient scrim (`rgba(23, 21, 36, 0.55)`).

### Elevation Philosophy (Dark vs. Light)
- **Dark Mode ("Dusk"):** Communicate hierarchy through **surface lightness stepping** (`bg` `#171524` → `surface` `#221F34` → `surfaceHigh` `#2B2740`) plus crisp **1px luminous borders** (`#312D48`). **Avoid heavy drop shadows** in dark mode.
- **Light Mode ("Dawn"):** Use `surface` (`#FFFDFA`) + `1px` `border` (`#E4DDD6`) + whisper-soft warm-tinted elevation (`shadowColor: "#252134"`, `shadowOpacity: 0.05`, `shadowRadius: 10`, `shadowOffset: { width: 0, height: 4 }`, `elevation: 2`).

---

## 5. Component Library Specifications

All components below exist in BabyDiary today and must conform to these exact states and anatomy.

### 5.1 Buttons & Interactive Controls
- **Primary Pill Button** (`Save`, `Continue`, `Yes, remind me`, `Save record`)
  - Shape: Full-width or content-hugging pill (`minHeight: 50`, `borderRadius: 9999`, `paddingHorizontal: 24`).
  - Fill: `primary`, Label: `onPrimary` (`16px`, SemiBold).
  - States: Pressed → `scale(0.98)` + `opacity: 0.9`; Disabled → `opacity: 0.45` (never change color to low-contrast gray-on-gray).
- **Soft Primary Pill Button** (`+ Add today's note`, `+ Add to this day`)
  - Fill: `primarySoft`, Label & `+` icon: `onPrimarySoft` (`15px`, SemiBold), `minHeight: 48`, `borderRadius: 9999`.
- **Secondary Sage Pill Button** (`Add today's note` alt, voice `Play` pill)
  - Fill: `secondarySoft`, Label & icon: `onSecondarySoft` (`15–16px`, SemiBold), `minHeight: 48` (or `40px` compact inline inside cards).
- **Ghost Outlined Button** (`Cancel`)
  - Transparent fill, `1px` `border`, `minHeight: 48`, `borderRadius: 9999`, Label: `text` (`16px`, SemiBold).
- **Quiet Text Button** (`Not now`, `Hide for this week`)
  - `minHeight: 44–48`, `surfaceAlt` pill (`Hide for this week`) or transparent (`Not now`), Label: `textMuted`.
- **Destructive Soft Pill** (`Delete entry`)
  - Fill: `dangerSoft`, `minHeight: 48`, `borderRadius: 9999`, Label & trash line icon: `danger` (`16px`, SemiBold).
- **Circular Icon Button** (header actions, Back chevron)
  - `IconButton`: `32px` circle, `20px` icon, `48px` touch area (`hitSlop`; the parent must leave that room), `borderRadius: 9999`, `surface` (Back) or `surfaceAlt` (calendar header actions) + `1px` `border`, `1.75px` stroke line icons (`expo-symbols` / crisp vector icons — never raw emoji or mismatched text glyphs `⚙︎`).

- **Loading Button** (`Button loading`: export, import, create book, send, share, delete baby, composer and vaccine save)
  - Disabled, with an `ActivityIndicator` in the label colour instead of label and icon. The width doesn't change and the screen reader label stays. Not for instant local writes.
  - Progress text ("Preparing 3 of 120…") goes on a `Progress` line above the button, never in its label.

### 5.2 Navigation Chrome
- **Floating Bottom Tab Bar** (`TabBar` in `src/components/TabBar.tsx`)
  - Floating capsule over the content (`surfaceHigh` fill, `1px` `border`, `borderRadius: 9999`, subtle modal shadow); nothing around it is painted and touches beside it reach the content.
  - Five equal slots (`flex: 1`, `minHeight: 48`): **Home**, **Calendar**, **Quick Add (`+`)** circular button (`56px × 56px`, protruding above the capsule, `primary` fill, `onPrimary` plus icon, soft warm elevation), **Health**, **Settings**. Labels are one line.
  - Active tab: `primary` icon + `12px` SemiBold label; Inactive tab: `textMuted`.
  - Every tab's scroll view takes `useTabBarSpace()` as bottom padding, so the last item scrolls clear of the bar.
- **Add Menu** (`src/components/AddMenu.tsx`, table in `src/lib/add-menu.ts`)
  - `+` turns into `×` and fans out buttons over a `scrimStrong` scrim: **Event**, **Health** → **Log**, **Foods**, **Growth** → **Temperature**, **Symptom**, **Medicine**, **Doctor visit**. `×` and the scrim close it; Android Back goes up one level.
  - Button: `52px` `surfaceHigh` circle with a `text` icon, `onScrim` `12px` SemiBold label under it, `72px` wide, two lines at most. Offsets from the centre of `+` are pulled in on screens narrower than `324px`.
  - In the tree, not a `Modal`, so the consent, update and lock screens cover it. Screen readers can't reach what is behind.
  - *Note:* Always render proper vector/SF Symbol icons on both iOS and Android (no empty box fallbacks).

- **Tab Header** (`TabHeader` in `src/components/Header.tsx`, the four tabs)
  - Fixed above the scroll view like the screen header. The **baby menu** on the left takes the free width (name truncates); Home puts the age under it. Right: Home the adjusted-age switch (only when there is a due date to adjust for), Calendar search and firsts (`48×48`), Health and Settings nothing.
- **Screen Header** (`src/components/Header.tsx`, every pushed screen)
  - Fixed above the scroll view, solid `bg`, covers the top inset. `48×48` circular Back button (`surface`, `1px` `border`) on the left, centred one-line title (`18px` Bold, header role), optional right slot as wide as Back so the title stays centred. Tapping the bar closes the keyboard.

### 5.3 Home Screen Components (`src/app/(tabs)/index.tsx`)
- **Home Header (`TabHeader`):**
  - Left: Baby's name (`display` `28px` Bold, one line) with a `27px` chevron, always shown; it opens the **baby menu**. Under it the age (`14px` tabular-nums `textMuted`).
  - Right, only when adjusted age is eligible: `48×48` circular switch (`secondarySoft` fill, `onSecondarySoft` swap icon). Its screen-reader label is the age text, its hint says what tapping does.
- **Baby menu (`BabyMenu`):** fade modal over `scrim`; a card near the top left under the safe area (`surfaceHigh`, `radius.xl`, `1px` `border`, max width `320`, scrolls when long). One `48` row per baby (radio; selected row `primarySoft`) with a `48×48` pencil button that opens Edit baby, then an "Add a baby" row. Tapping outside or Android Back closes it.
- **Upcoming Vaccine Banner (Conditional — Warm Amber ONLY Here):**
  - Background: `alertSurface`, Border: `1px` `alertBorder`, `borderRadius: 22`, `padding: 16`.
  - Left: `40×40` rounded (`16px`) icon well (`rgba(226, 149, 100, 0.16)`, syringe icon in `alert`), Title (`15px` Bold `text`), vaccine list (`13px` `textMuted`), due countdown (`13px` SemiBold tabular-nums in `alert`).
  - Right: Solid `alert` pill button `Log done` (`minHeight: 44`, `paddingHorizontal: 16`, `#1E1826` SemiBold text).
- **Developmental Phase Card:**
  - Background: `surface`, Border: `1px` `border`, `borderRadius: 22`, `padding: 20`.
  - Eyebrow: `WEEK 14 · DEVELOPMENTAL PHASE` (`12px` SemiBold uppercase in `secondary`).
  - Title (`20px` Bold) + calm 2-line `summary` (`16px` `textMuted`).
  - Expanded body: Two clean sub-sections (`WHAT YOU MIGHT NOTICE` with `6px` `secondary` dots, `SIMPLE WAYS TO SUPPORT` with `6px` `primary` dots).
  - Footer toggle (`minHeight: 48`, top `1px` `border`): `"What you might notice · Ways to support"` (or `"Hide details"` when open) + rotating chevron.
- **Focus Tip Card (`What to pay attention to`):**
  - 2–3 stacked cards (`surface`, `1px` `border`, `borderRadius: 22`, `padding: 16`).
  - Header row (`minHeight: 48`): `40×40` tinted rounded (`16px`) icon well (`Safety`: shield in `catMilestone`; `Play`: smile in `catDiary`; `Health`: heart in `catHealth`), uppercase category kicker (`11px` Bold), `16px` Bold title, and expand chevron.
  - Expanded state: Top `1px` `border`, full `15px` `textMuted` detail paragraph + right-aligned `"Hide for this week"` `surfaceAlt` pill (`minHeight: 44`, `13px` SemiBold `textMuted`).
- **Recent Memory Card + Quick Add:**
  - Section header above card: `"Recent memory"` (`18px` Bold) + right-aligned relative date & age (`13px` tabular-nums `textMuted`).
  - Card: `surface`, `1px` `border`, `borderRadius: 22`, `overflow: "hidden"`.
  - Photo (if present): Edge-to-edge top hero (`height: 176`), dark-mode dimming veil (`photoDimOpacity`), subtle bottom scrim (`rgba(23, 21, 36, 0.45)`), frosted bottom-left category pill (`rgba(23, 21, 36, 0.68)`, `#ECE7F5`).
  - Content (`padding: 16`, `gap: 14`): 2-line `16px` note, recessed interactive Voice Note pill (`minHeight: 44`, mic icon in `primary` + `"Voice note · 0:18"`), and full-width `primarySoft` `"+ Add today's note"` pill button.

### 5.4 Calendar & Day Detail Components (`src/app/(tabs)/calendar.tsx`, `src/app/day/[date].tsx`)
- **Calendar** (tab): one endless vertical list, one block per month, from 10 months before the birth month to next month; opens on the current month. Weekday names (`12px` SemiBold `textMuted`) stay fixed under the header. No arrows, chips or legend.
  - Month block: title `20px` Bold tabular-nums in a `44pt × font scale` row, then 4–6 rows of square cells (`(width − 40) / 7`). Heights are computed (`lib/calendar.ts`), so keep them explicit.
  - Header right: filter (`Select` with the filter icon), search, star.
  - Day cells (`borderRadius: 12`, tabular-nums `14px`):
    - **Today:** solid `primary` fill + `onPrimary` Bold day number.
    - **Photo day:** full-bleed photo thumbnail with a centered day number pill (`scrim`, `onScrim`).
    - **Non-photo entry day:** `6px` category-colored dot(s) below the day number.
    - **Birthday** (birth date and yearly): large cake icon (`onPrimarySoft`) instead of the photo, small day number, entry dots.
    - **Estimated conception:** small heart badge, top left. **Vaccine due** (today to end of next month): `syringe` badge in `catVaccine`, top right. Badges sit on a `surface` circle; every marker is also in the cell's accessibility label.
    - **Disabled day** (before the earliest entry date, or in the future without a vaccine due): number and dots at `opacity: 0.30`; markers stay full.
    - **Empty day:** clean open space, no dashes or warnings.
- **Day Detail Header:** `‹ Back` button, Date (`22px` Bold), Historical age subtitle (`"Maya was 6 weeks, 2 days old"` in `textMuted`).
  - Before birth the subtitle reads `"3 weeks before Maya was born"`. The conception day adds `"Estimated conception"` (heart icon); a day with vaccines due lists their names (syringe icon). A future day has no add button and no empty state.
- **Memory Entry Card:**
  - `surface` card (`borderRadius: 22`, `1px` `border`, `padding: 16`, `gap: 14`).
  - Top row: Category + milestone pill badge (tinted at 16% of category color + `8px` dot) + right-aligned tabular time/date.
  - Note body (`16px`), 2-column or wrapping photo grid (`borderRadius: 16`, `photoDimOpacity` veil), and inline recessed **Voice Player Bar** (`surfaceAlt`, `borderRadius: 9999`, `secondarySoft` `Play`/`Pause` pill left + tabular duration right).
- **Empty Day State:** Centered `surface` card (`borderRadius: 22`, `padding: 20`) with `44×44` `secondarySoft` crescent-moon icon circle, `"Nothing saved for this day yet."` (`16px` SemiBold), subtle reassurance (`"Quiet days are part of growing too."` in `textMuted`), and `primarySoft` `"+ Add to this day"` button.

### 5.5 Forms, Inputs, Media & Modals (`compose.tsx`, `log-vaccine.tsx`, `onboarding.tsx`, `(tabs)/settings.tsx`, `BabyForm.tsx`, `DateField.tsx`)
- **Add / Edit baby (`BabyForm`):** header, name, birth date, optional due date, fixed Save. Edit baby adds the Memory book section and Delete under the fields. 
- **Settings** (tab): app settings only, each applied at once, no Save. Top to bottom: Country and Language as two equal columns (country note under both); Appearance (dark mode, primary color, live preview); **For all babies** (vaccine reminders, developmental leap windows); Privacy (app lock, diagnostics); Help & feedback; Your data (Export and Import as two equal columns with short labels, errors and progress above them at full width); footer note.
- **Text Input & Multiline Note Area:**
  - Label above (`14px`, SemiBold, `text`), `6px` gap to input. Never use floating labels.
  - Idle: `surfaceAlt`, `borderRadius: 16`, `1px` `border`, `minHeight: 48` (multiline: `minHeight: 120`, `maxHeight: 200`, then it scrolls inside), `paddingHorizontal: 16`, `16px` `text`, placeholder in `textSubtle`.
  - Single-line inputs show a clear button (`×`, `48px` wide) while they hold text; multiline inputs don't.
  - Enter moves to the next input; on the last one it only closes the keyboard, it never saves. Long texts (diary note, feedback body) keep Enter for a new line.
  - Focused: `1.5px` `primary` border + soft `primarySoft` ring.
  - Error: `1.5px` `danger` border + `dangerSoft` fill + inline `13px` `danger` message with alert-circle icon below.
- **Date Field (`DateField`):**
  - Android: Tappable `surfaceAlt` pill (`minHeight: 48`, `borderRadius: 9999`, `1px` `border`, calendar icon in `primary` + tabular date).
  - iOS: Native `DateTimePicker` with `themeVariant={colorScheme}` so dark/light picker chrome always matches the active theme.
- **Select (`Select`, Country, Language):** `surfaceAlt` pill (`minHeight: 48`, `borderRadius: 9999`, `1px` `border`) with the selected option's dot (if it has one), its label + `textMuted` chevron. Opens a fade modal over a `scrim` backdrop with a bottom sheet (`surfaceHigh`, `radius.xl` top corners, title + one `minHeight: 48` radio row per option, with an optional `8px` colour dot; selected row `primarySoft` fill + `text` SemiBold text). Country and Language are Selects, not chip groups. With `icon` the trigger is an `IconButton`, with an `8px` `onPrimarySoft` dot while the value is not the first option (Calendar filter). Country has a `textMuted` caption note under its label (why it is asked: vaccine schedule); it defaults from the language. Language options show each name in its own language and switch the app live.
- **Selectable Chip Groups (Categories, Milestone Presets):**
  - Wrapping flex row (`gap: 8`), `minHeight: 42–44`, `paddingHorizontal: 16`, `borderRadius: 9999`. Composer categories: two per row, equal halves. Health tabs and measures: equal widths across the row.
  - Idle: `surfaceAlt` + `1px` `border` + `text` (category chips include an `8px` category dot). Selected: `primary` + `onPrimary` SemiBold.
- **Appearance (`ThemePicker`, Settings → Appearance):** two equal columns.
  - Left: "Dark mode" label with a `Switch`, under it a labelled "Primary color" `Select` (orange, pink, green, each with a dot of its `primary` in the current mode).
  - Right: one live preview in the current tokens (header line, card with two text lines and a primary button, vaccine-banner strip). Decorative: hidden from screen readers.
- **Setting Toggle Row:**
  - `minHeight: 48–52`, label (`15px` SemiBold `text`) + optional 1-line helper (`13px` `textMuted`) on left; `Switch` on right using **`secondary`** (`#8FB8A6` / `#6D9C89`) active track + white thumb, and `surfaceAlt` track + `textMuted` thumb when off.
- **Photo Attachment Strip (Composer):**
  - Grid of three equal square columns (`8px` gap) of rounded (`16px`) thumbnails (`photoDimOpacity` veil). Top-right `28×28` circular remove button (`rgba(23, 21, 36, 0.78)` with `#ECE7F5` `×` icon, `hitSlop={8}`), followed by a dashed `surfaceAlt` `"Add photos (n/5)"` tile with camera line icon, hidden at 5.
  - Tapping a photo (also a feedback screenshot) opens `PhotoViewer`: full screen over `scrimStrong`, swipe between photos, pinch or double tap to zoom, `n of m`, close button; Android Back closes it.
- **Voice Note Control (Composer — 3 States):**
  1. *Idle:* Full-width `surfaceAlt` rounded (`16px`) bar (`minHeight: 52`, mic icon in `primary` + `"Record a voice note"` over `"Up to 2 min"` left, `"Tap to start"` `textMuted` right).
  2. *Recording:* `primarySoft` container (`borderRadius: 16`, `1px` `primary` border, `minHeight: 52`), gently pulsing `10px` `danger` dot + `"Recording"` + live tabular timer (`0:14`), and compact `primary` `"Stop"` pill button (`minHeight: 40`).
  3. *Recorded:* `surfaceAlt` bar (`borderRadius: 16`, `minHeight: 52`), `secondarySoft` `Play`/`Pause` pill left, minimal 7-bar sage waveform center, tabular duration (`0:18`), and `danger` `"Delete"` action right.
  - *Permission denied:* `dangerSoft` rounded (`16px`) inline banner with mic-off icon (`danger`) + calm `13px` `text` message.
- **Footer Bar** (`FooterBar` in `ui.tsx`: Send, add-baby Save, composer Save, Create book, Share)
  - The screen's main action, fixed under the scroll view: solid `bg`, `1px` top `border`, `paddingHorizontal: 20`, `12px` padding plus the bottom inset (no inset while the keyboard is open). Stays above the keyboard: a screen with inputs wraps it and its scroll view in `KeyboardAvoidingView behavior="padding"`.
  - General errors and progress text go in the bar above the button; field errors stay next to their field. Not used on Settings or the entry forms.
- **Pop-ups** (`PopupCard`: health, food, growth and vaccine forms, crash report question, delete baby, restore)
  - Centred card over `scrim`, `paddingHorizontal: 20`, max 90% height with inner scroll, stays above the keyboard on both platforms. The composer is not a pop-up: it is a pushed screen with `Header` and `FooterBar`, no Cancel; going back keeps a draft.
  - Cards with a Cancel button: tapping outside only closes the keyboard, so typed input isn't lost. The crash report question closes on a tap outside.
  - Android Back closes it and saves nothing, except while saving, deleting, exporting, replacing or restoring. On the crash report question closing means "Not now". There "Yes" is the primary button and "Not now" a ghost button (owner's choice, 2026-12-27).
  - Forms are `transparentModal` routes with a fade. The crash report question is an in-tree overlay (not a `Modal`) so the app lock covers it. Delete and restore use a RN `Modal`.
  - The screen behind is hidden from screen readers.
- **Elevated Modal & Onboarding Cards (pop-ups, `onboarding.tsx` step 2):**
  - Container: `surfaceHigh`, `borderRadius: 28`, `1px` `border`, `padding: 20`.
  - `Log Vaccine`: Eyebrow `LOG IMMUNIZATION` (`alert`), title, vaccine names, `surfaceAlt` date row, side-by-side `Cancel` (outlined ghost) and `Save record` (`primary`) pills.
  - `Reminders Permission`: centred `132×132` `secondarySoft` tile (`radius.xl`) with a `44px` bell, centred title (`"Remind me before vaccines?"`) and calm body copy, full-width `primary` `"Yes, remind me"` + quiet `"Not now"` below.

---

## 6. Motion & Micro-Interaction Philosophy

- **Engine:** `react-native-reanimated` (already installed). Animate **exclusively** `transform` (`scale`, `translateY`, `rotate`) and `opacity` on the UI thread. Never animate `width`, `height`, `top`, or `left` directly on heavy layouts.
- **Spring Baseline:** Gentle, weighty, calm springs (`damping: 20`, `stiffness: 180`, `mass: 0.9`) — never snappy/bouncy arcade springs.
- **Micro-Interactions:**
  - *Button press:* Subtle `scale(0.98)` spring press-in.
  - *Accordion expand (Phase & Focus cards):* Smooth chevron `180°` rotation + gentle opacity/layout fade (`220ms`).
  - *Voice recording indicator:* Slow, calm breathing pulse (`opacity: 0.45 → 1.0`, `scale: 0.86 → 1.0`, `1800ms` ease-in-out loop).
  - *Add menu:* `+` rotates `45°`; a level's buttons spring out from behind `+` while the previous ones fade (`150ms`). Reduce Motion: fade only.
  - *Save entry confirmation:* Gentle subtle haptic feedback (light impact) — zero confetti explosions.
- **Accessibility:** Always honor `useReducedMotion()` — disable transforms/pulses and fall back to instant or soft `150ms` opacity transitions when Reduce Motion is enabled.

---

## 7. Theme Implementation Rules for Agents

Every coding agent modifying UI files MUST follow these rules:

1. **Single Theme Hook (`useTheme()`):** Never import a static `theme` object in screens; use `useTheme()` or `makeStyles` (one sheet per token set). The user picks dark mode on or off and a primary colour; there is no "System" option. Until the first toggle the mode follows the phone (`app.json` `"userInterfaceStyle": "automatic"`), also after a colour pick. `isDark` is true for the dark sets; only the colour dots read `themes.*` directly.
2. **Zero Hardcoded Hex Colors in Screens:** Never write `#FFFFFF`, `#000000`, `#B3483F`, etc. inside `src/app/**` or `src/components/**`. Every color MUST come from `tokens.<role>`.
3. **System Chrome Sync:**
   - Render `<StatusBar style={isDark ? "light" : "dark"} />` from `expo-status-bar`.
   - Sync Expo Router / React Navigation container background with `tokens.bg` so screen transitions never flash white in dark mode.
   - Pass `themeVariant={isDark ? "dark" : "light"}` to iOS `DateTimePicker` and proper `trackColor` / `thumbColor` to `Switch`.
4. **Photo Glare Protection in Dark Mode:** When displaying bright baby photos on `Dusk` dark surfaces, frame them with a `1px` `border` (`#312D48`) and subtle dim scrim (`rgba(23, 21, 36, 0.14)` via `photoDimOpacity`) so 2 AM viewing stays gentle on the eyes (`0` in Light Mode).
5. **Preserve Existing `testID` & Accessibility Props:** Visual redesigns MUST keep every existing `testID`, `accessibilityRole`, `accessibilityLabel`, and `accessibilityState` intact so Maestro E2E flows (`e2e/*.yaml`) and screen readers continue passing without regressions.

---

## 8. Anti-Patterns (Strictly Banned)

Agents and design prompts MUST NEVER introduce:
- **No Emojis as UI Icons:** Replace raw emoji/text glyphs (`⚙︎`, `🎙`, `💉`, `🎉`) with crisp line icons (`expo-symbols` / consistent vector icons).
- **No Pure Black (`#000000`) or Blinding Pure White Text (`#FFFFFF`) in Dark Mode:** Always use `#171524` canvas and `#ECE7F5` off-white text.
- **No AI Purple/Cyan Neon Glows:** No glowing borders, neon gradients, or futuristic sci-fi aesthetics.
- **No Alert Colors on Diary UI:** Never put red/amber badges, streak counters, or "You missed 3 days" prompts anywhere outside vaccine due windows.
- **No Feed/Diaper Timers or Clinical Percentile Charts on Home:** Keep Home focused on gentle awareness + memory capture.
- **No `Inter` or Generic Serif Fonts:** Stick to `Plus Jakarta Sans` (with system rounded sans fallback).
- **No Nested Cards-Inside-Cards-Inside-Cards:** Maximum one card layer over `bg` (use subtle hairline dividers or negative space inside cards).
- **No Raw Spinners for Content Loading:** Use calm layout-matched subtle placeholders or render instantaneously from local SQLite. (A spinner inside a button running a user action is fine, see §5.1.)
- **No Unreachable Top-Only Primary CTAs:** Primary capture actions must remain easy to tap one-handed.

---

## 9. Agent Pre-Flight Checklist (Before Declaring Any UI Task Done)

- [ ] Verified in dark and light, in **all three** primary colours, with zero hardcoded hex values in screen/component files.
- [ ] All text/background pairs meet WCAG AA (≥ 4.5:1 body, ≥ 3:1 large text); buttons use `onPrimary` dark plum ink on peach fills.
- [ ] Alert colors (`alert` / `alertSurface`) appear **only** on vaccine due/overdue UI.
- [ ] All tap targets are ≥ 48px (≥ 44px with `hitSlop` for compact icons); body text ≥ 16px.
- [ ] Safe areas (`useSafeAreaInsets`) respected on top, bottom, and modals; no white flash during navigation in dark mode.
- [ ] All `testID` and accessibility attributes preserved; `npx expo lint` and `npx tsc --noEmit` pass cleanly.
