# BabyDiary: UI Improvement Plan

Status: 🔄 **in progress** (decisions agreed 2026-12-26). Task status: `mobile/PROGRESS.md`, "UI improvements". Source: `docs/ui-improve.txt` (items 1 to 14 use its numbers) plus the owner's additions of 2026-12-26 (items 15 to 20).

Paths are relative to `mobile/`. Tasks follow `docs/workflow.md`; checks follow `mobile/VALIDATION.md`.

## 1. Summary

The draft changes how the app is moved around in, not what it stores. **No database migration and no change to the export format.**

| | Today | After |
|---|---|---|
| Bottom bar | Home · **+** · Calendar, takes its own strip | Home · Calendar · **+** · Health · Settings, floats over the content |
| Top of the 4 main screens | Different on each, scrolls away | Same fixed header: baby name + chevron, screen icons on the right |
| Changing baby | Chips on Home, only with 2+ babies | Dropdown on every main screen: pick, edit, add |
| Settings | Baby profile and app settings in one form with Save | App settings only, applied at once. Baby profile moves to a new Edit baby screen |
| **+** | Opens the composer | Opens a menu: Event, or Health → Log / Foods / Growth → 4 log kinds |
| Small forms | Full-screen modals | Card over a dimmed screen |
| Calendar | One month, arrows, filter chips | Endless vertical scroll, from 10 months before birth to next month, with birthdays, estimated conception and upcoming vaccines |
| Entries | From the birth date | From 10 months before the birth date |

Most risky, in order:

1. **Entries before birth.** The app assumes everywhere that a date is on or after the birth date, and the age code throws an error otherwise (item 15).
2. **Editing or deleting a baby who isn't the active one.** The current code would silently switch babies (§4.3).
3. **Pop-ups leave the screen behind alive**, so screen readers and E2E tests can reach it (§3, item 10).
4. **E2E:** 31 lines in 17 test files use the Settings button on Home, which goes away. 19 of the 24 Maestro flows need an edit (§6).

**When:** before the R8 big-diary performance test and before store screenshots. The calendar query and every main screen change, so doing those first means doing them twice.

## 2. Decisions (agreed 2026-12-26)

| # | Decision |
|---|---|
| **D1** | One country for **all** babies. Changing it in Settings updates every baby. |
| **D2** | No "System" theme option. Until the first pick the app follows the phone; after that the pick stays. |
| **D3** | Vaccine reminders **and leap windows** are in Settings and apply to all babies. Memory book and Delete are on Edit baby. |
| **D4** | The entry category "Growth / Health" is renamed "Health" in all 6 languages. The stored value stays `health`. |
| **D5** | The composer does not get the fixed bottom button in this round. |
| **D6** | The Health screen keeps its own add buttons. |
| **D7** | Long jobs: spinner in the button, progress in a line of text above it. |
| **D8** | Entries can be added from 10 months before the birth date (item 15). |
| **D9** | The calendar shows birthdays, estimated conception and upcoming vaccines (items 16 to 18). |
| **D10** | Tapping outside a pop-up closes it, always (item 19). |

Already settled by the draft, where a later item overrides an earlier one:

- Item 13 beats item 3: Settings is a tab, not an icon on Home, and the baby name is on the **left**.
- Item 13 beats item 12: the name takes the left side of the Calendar header, so the filter becomes an icon on the **right**, before search and star.

## 3. Analysis by item

### Item 1: Tab bar floats over the content

- **Now:** `(tabs)/_layout.tsx` draws a capsule inside a full-width `wrap` with a solid background.
- **Change:** `wrap` becomes `position: "absolute"` at the bottom, no background, `pointerEvents="box-none"` so touches beside the capsule reach the content.
- Export one `useTabBarSpace()` (bar height + gap + bottom inset). Home, Calendar, Health and Settings use it as bottom padding.
- **Fit:** five slots on a 360 pt phone leave about 60 pt per tab, but tabs have `minWidth: 92` today. Use `flex: 1`, and labels with `numberOfLines={1}`. Check "Configuración" (es) and large font sizes.

### Items 2 and 5: Shared fixed header

New `src/components/Header.tsx`, outside the scroll view: 48 pt back button on the left, centred one-line title, optional right slot, solid background including the status bar area.

| Screen | Back button testID (keep) | Note |
|---|---|---|
| `feedback` | `feedback-back` | |
| `add-baby` | `add-baby-back` | |
| `book` | `book-back` | |
| `firsts` | `firsts-back` | Was in the list header |
| `search` | `search-back` | Keep the input under the header, fixed too |
| `doctor-summary` | `summary-back` | Title: baby name. Age stays in the content |
| `share-card` | `share-back` | |
| `day/[date]` | `day-back` | Title: the date (`day-title`). `day-age` stays in the content |
| `edit-baby` (new) | `edit-baby-back` | |

- `health` and `settings` lose their back button (item 13).
- The native stack header was considered. It can't carry these testIDs or hold the baby dropdown, so one custom header serves both cases.
- The status bar strip in `TabsLayout` can go: the header covers that area.

### Item 3: Settings and Edit baby

**Settings** (tab), in this order:

| Block | Content | Saves |
|---|---|---|
| Region | Country and Language, two equal columns | At once |
| Appearance | Three preview blocks (below) | At once |
| For all babies | Vaccine reminders and leap windows switches (D3) | At once |
| Privacy | App lock, Share crash reports and usage | At once |
| Help & feedback | Report a problem, Suggest a feature | |
| Your data | Export and Import, two equal columns | |
| Footer | "Your diary is kept on this phone…" | |

- With no form left, the **Save button and the module-level `draft` hack in `settings.tsx` are deleted**. That hack only kept unsaved edits when a language change remounts the screen.
- "Export my data" and "Restore from a backup" don't fit half a row in most languages. Add short `settings.exportShort` / `settings.importShort` labels, and keep the full text as the accessibility label.
- Half-width selects: `Select` needs a `style` prop and a one-line label ("Vương quốc Anh" is the long case).

**Edit baby** (new `src/app/edit-baby.tsx`, param `id`): name, birth date, due date, fixed Save, then memory book and Delete. The fields match `add-baby.tsx`, so build both from one `BabyForm`.

**Appearance**
- Each block is a small drawing (card, two text lines, a button) painted with that theme's own tokens, with its name underneath. `accessibilityRole="radio"`.
- Pink is a third token set with the same roles. Starting values, checked for contrast (WCAG ratio):

| Role | Pink | Ratio |
|---|---|---|
| `bg` / `surface` / `surfaceAlt` | `#FBF4F6` / `#FFFCFD` / `#F5E9ED` | |
| `text` on `bg` | `#2E2030` | 14.2 |
| `textMuted` on `surfaceAlt` | `#6B5870` | 5.5 |
| `primary`, with `onPrimary` text on it | `#E58FAB` / `#2E2030` | 6.5 |
| `primary` as text on `primarySoft` | | **2.0, fails** |

- That last failure exists in today's light theme too (1.8): soft buttons use `primary` as text. Fix both light themes with one new `onPrimarySoft` token instead of copying the problem.
- Alert, danger and category colours stay as in the light theme.
- **Technical trap:** `useTheme()` picks tokens from the phone's colour scheme. Light and Pink are both "light", so switching between them would re-render nothing. The palette needs its own subscription, as `useLang()` already does with `useSyncExternalStore`. `makeStyles` then builds three sheets.
- `isDark` stays correct (Pink = false), so the status bar and date pickers need no change. The feedback report's `theme` field should send `pink`; the backend stores it as plain text.
- Related open bug (`PROGRESS.md`): with the phone in light mode and the app in Dusk, iOS status bar text is dark on dark. Check it again here.

### Item 4: Crash report question as a small pop-up

- This is `ConsentPrompt` ("Help improve Colly?"), the only full-screen one. The question after a crash is already a system alert.
- Change the style only: scrim plus a centred card. Keep it in the view tree, not a `Modal` or `Alert`, because the app lock must cover it.
- Keep both buttons equal, with nothing preselected (privacy decision B). Tapping outside counts as "Not now" (item 19): sharing stays off, so this is the private choice.

### Item 6: Placeholders that say what to write

| Field | Today | Proposed English |
|---|---|---|
| `feedback-title` | none | A few words about the problem / idea |
| `feedback-body` (problem) | none | What did you do, and what went wrong? |
| `feedback-body` (feature) | none | What would you like Colly to do? |
| `feedback-steps` | none | e.g. Every time I open the calendar |
| `feedback-email` | none | you@example.com |
| `growth-weight` / `length` / `head` | none | e.g. 6.2 / 62 / 41 (other numbers for lb and in) |
| `delete-baby-name` | none | The baby's name |
| Baby name (onboarding, add, edit) | Name | What do you call your baby? |
| `food-name` | Food | e.g. Mashed carrot |
| Food, growth, temperature, vaccine notes | Note (optional) | Anything you want to remember |

- `compose-note`, `search-input`, `health-temp`, `health-text` and the doctor visit note are already good.
- Where "Note (optional)" was the only label, add a real `Label` above; otherwise the field loses its name.
- **Test trap:** Android reports the placeholder of an empty field as its text. Don't use words the E2E flows assert on: Cough, Egg, Pear, Rash, Vitamin D.

### Item 7: Even padding in blocks

`section` in `feedback.tsx` and `settings.tsx` is the same style copied twice, with 16 pt at the sides and 4 pt top and bottom. Move it to one `Section` in `ui.tsx` with 16 pt on all sides. The Home cards already have 16.

### Item 8: Fixed action button

- New `FooterBar`: solid background, bottom inset, sits above the keyboard.
- Use it on `feedback` (Send), `add-baby` and `edit-baby` (Save), `book` (Create), `share-card` (Share). `doctor-summary` has no main action.
- **Keyboard:** Android draws edge to edge, so the keyboard covers the footer unless it is moved. `search.tsx` already works around this by hand. Test on both platforms.
- Errors stay next to their field. When Send fails validation, scroll to the first bad field, since the button is no longer beside it.

### Item 9: Loading state on buttons

Add `loading` to `Button`: disabled, spinner instead of the label, same width, `accessibilityState.busy`, and the label kept for screen readers.

| Use it | Leave as is |
|---|---|
| Export (Settings, backup card, update screen, delete and restore dialogs), Import, Replace | Health, food and growth Save: a local write takes milliseconds, so a spinner would only flash |
| Create book, Send feedback, Share card, Delete baby | Cancel and other secondary buttons |
| Composer Save (waits for photos), vaccine Save (waits for reminders), "Yes, remind me" | |

`DESIGN.md` §8 bans raw spinners for *content* loading. Add the button exception there.

### Item 10: Small forms as pop-ups

- Applies to `health-entry`, `food-entry`, `growth-entry`, `log-vaccine`. The composer stays a full screen.
- **Change:** `presentation: "transparentModal"` with a fade, plus a shared `PopupCard` (scrim, centred card, scrolls past 90% height, moves with the keyboard). `DeleteBaby` and `RestoreBackup` already contain this exact card, so extract it from there.
- They stay routes, so `useIsFocused` still changes and the lists behind refresh after a save.
- Tapping the dimmed area, Cancel and Android Back all close it (item 19).
- **Accessibility:** the screen behind stays mounted. Use `accessibilityViewIsModal` on iOS and hide the tabs with `importantForAccessibility` on Android while a pop-up is open.

### Item 11: Health category without Growth

Change `cat.health` and `cal.filterHealth` in six locale files. It shows up in the composer, search, calendar, day detail, Home, share card and memory cards. No code or data change. Old entries that mention growth stay under Health. Update `DESIGN.md`, the UI kit HTML and the product spec.

### Item 12: Calendar

- **List:** a `FlatList` with one item per month, from 10 months before the birth month to next month. Weekday names stay fixed under the header.
- **Range:** new pure function `monthRange(birthISO, todayISO)` in `lib/calendar.ts`. `monthGrid` and `addMonths` are reused; the arrows go.
- **Opening on this month:** `initialScrollIndex` with `getItemLayout`. Heights can be computed (4 to 6 weeks per month), but the month title must be multiplied by the font scale or the list opens in the wrong place with large text.
- **Data:** one `monthSummary` call for the whole range instead of one per month. The function already takes any range. Measure it in R8; if slow, load by visible month.
- **Next month** is visible. Its days stay disabled, except days with a vaccine due (item 18).
- **Birth date cell:** a large cake icon instead of the photo, small day number, entry dots kept, "{name}'s birthday" in the accessibility label. Also on every later birthday (item 16). Icons: `birthday.cake` (SF Symbols) and `cake` (Material); both are in the installed packages.
- **Filter:** give `Select` an icon trigger and coloured dots per option. The options then also replace the legend, which can't repeat under every month. A dot on the icon shows that a filter is on. The option testIDs come out the same as today (`cal-filter-milestone`…).

### Item 13: Four tabs and one header

- `health.tsx` and `settings.tsx` move into `(tabs)/`. Their URLs don't change.
- **Header left:** name + chevron on all four, also with one baby (the menu is now the way to edit and add). Home also shows the age under the name.
- **Header right:** Home: the adjusted-age switch (`age-pill`), only when there's a due date to adjust for. Calendar: filter, search, star. Health and Settings: empty.
- **Dropdown:** one row per baby (tap to pick, pencil to edit), then "Add a baby". Use a `Modal`, as `Select` does, so the app lock behaves the same.
- **Day detail → Health:** `router.push("/health")` would now stack a second set of tabs, a bug fixed once before (see the comment in `_layout.tsx`). Use `dismissTo` with the date. Health then has no way back to the day, which the draft accepts.
- **Sticky date filter:** a tab stays mounted, so the `date` param would still filter Health on the next visit. Clear it when the tab loses focus.
- **Go-to-Home calls** (`dismissTo("/")` after a reminder tap, restore, add or delete): check that each really lands on the Home tab when started from Settings or Health.
- **Language change** remounts the whole stack. The user must still be on Settings afterwards.

### Item 14: Add menu

```
closed ──+──▶ root ──Event───▶ composer
               └────Health──▶ health ──Foods──▶ food pop-up
                                ├──Growth──▶ growth pop-up
                                └──Log─────▶ log ──▶ Temperature / Symptom / Medicine / Doctor visit
```

- One state value (`closed | root | health | log`) and one table of buttons per level. Drawn in `TabsLayout`, above the bar and below the consent, update and lock screens.
- **Positions** from the centre of **+**, in points, checked for a 360 pt screen with 72 pt wide labels:

| Level | Buttons (x, y) |
|---|---|
| root | Event (−72, −88), Health (72, −88) |
| health | Log (−104, −72), Foods (0, −128), Growth (104, −72) |
| log | (−126, −60), (−46, −128), (46, −128), (126, −60) |

- **Motion:** existing spring, `transform` and `opacity` only. Going a level deeper, the old buttons fade out while the new ones come out from behind **+**. With Reduce Motion: fade only.
- **Closing:** **+** turns into × and closes; so does tapping the dimmed area. Android Back goes up one level.
- Each button has an icon **and** a text label. While open, screen readers can't reach the page behind.
- Close the menu before opening the form, so it isn't still open on return.
- Adding an entry goes from 1 tap to 2. "Add today's note" on Home stays as the one-tap way.

### Item 15: Entries before birth

- New pure function `earliestEntryDate(birth)` = birth − 10 months. It is the lower limit in the composer, for "Also save for {twin}", and for which calendar days open.
- Health log, food, growth and vaccine forms keep the birth date as their limit: none of them make sense earlier.
- **Day detail** shows no age before birth today. Show "{age} before {name} was born" instead. `ageOn` throws for a date before birth, so call it with the dates swapped.
- Already safe: Firsts and the share card skip the age before birth; "On this day" never goes past birth; restore accepts any valid date.
- **Memory book:** year 1 starts 10 months before birth, one "Before birth" page per month with entries (owner, 2026-12-27). The cover prefers a photo from after birth.

### Item 16: Birthdays

Cake icon on the birth date and on each yearly birthday up to next month. A 29 February birth shows on 28 February in other years, which is what `addMonths` in `lib/book.ts` already does.

### Item 17: Estimated conception date

- 266 days before the due date, or before the birth date when no due date is set.
- Marked with its own small icon and "Estimated conception" in the accessibility label. The day detail repeats it in words, so the icon explains itself.
- Computed when shown. Never stored, exported or sent.
- It can fall outside the 10-month range when the baby was born very late or early; then it isn't shown.

### Item 18: Upcoming vaccines

- Days from today to the end of next month on which a dose is due and not logged get a syringe icon in the vaccine colour. Overdue doses stay on the Home banner only.
- These days open even though they are in the future. The day detail lists the vaccine names and has no add button.
- Uses the same schedule and done list as the Home banner. No country schedule ("Other"): nothing shown.

### Item 19: Tap outside to close

- Applies to every pop-up: the 4 entry forms, crash report question, delete baby, restore confirmation, baby dropdown, selects, add menu.
- **Exceptions, because work is running:** saving, deleting, exporting, and restoring. The update screen isn't a pop-up and stays.
- Closing a form drops what was typed, the same as Cancel.
- The dimmed area gets a "Close" label for screen readers, as in `Select`.

### Item 20: Bigger splash icon (owner, 2026-12-26; done last)

- The icon opens at `imageWidth: 120` in `app.json`. Target: 3 times bigger, 360.
- **iOS:** 360 pt fits every supported iPhone (375 pt and wider), almost edge to edge.
- **Android:** the system cuts its opening icon to a circle of 192 dp, so 360 showed only the baby and 180 was the largest uncropped size. Since 2026-12-28 the app shows the picture itself at 360: see F18 in §7.
- It's a native change: run prebuild and rebuild both apps. Check cold start in light and dark on both platforms.

## 4. Shared code changes

### 4.1 New files

| File | Used by |
|---|---|
| `components/Header.tsx` | 9 pushed screens, and the main-screen header |
| `components/BabyMenu.tsx` | The 4 tabs |
| `components/BabyForm.tsx` | `add-baby`, `edit-baby` |
| `components/PopupCard.tsx` | 4 entry forms, consent, delete, restore |
| `components/AddMenu.tsx` | `TabsLayout` |
| `app/edit-baby.tsx` | |

`Section`, `FooterBar`, `Button.loading` and the `Select` additions go in `components/ui.tsx`. No new packages.

### 4.2 Data

Two small functions in `lib/db.ts` that update every baby: country and leap windows (D1, D3). Call `syncVaccineReminders` after a country change. A new baby already copies both from the active one.

### 4.3 The active baby must not change by accident

Today only the active baby can be edited or deleted. The new menu allows any baby, and three places break:

| Place | Problem | Fix |
|---|---|---|
| Saving Edit baby | `setBaby(next)` also makes that baby active | `setBabies(upsertBaby(babies, next))` |
| `setBabies` in `_layout.tsx` | Always activates the first baby | Only replace the list. `pickActive` already falls back to the first when the active one is gone |
| `DeleteBaby`, `book.tsx` | Work on the active baby only | Take the baby from a prop / `id` param. **Deleting the wrong diary can't be undone**, so this needs its own test |

### 4.4 Text

Roughly 35 new keys and 10 removed, in all six locale files. `i18n.test.ts` fails if a language is missing one. Native-speaker review is already on the release list; add these.

### 4.5 Documents that become wrong

- `mobile/DESIGN.md`: tokens (Pink, `onPrimarySoft`), §5.1 loading, §5.2 navigation, §5.3 Home header, §5.4 calendar, §5.5 pop-ups, §7 theme options, §8 spinner rule.
- `content/legal/support.md`: "Settings → Add another baby", "Settings → Delete [name]'s diary", "Settings → Restore from a backup".
- `content/legal/privacy_policy.md`: "delete a baby's diary in Settings".

## 5. Build order

Each task is one reviewable diff that leaves the app working and its E2E flows green.

| Task | Items | Content | Depends on |
|---|---|---|---|
| **U1** | 6, 7, 11 | Placeholders, `Section` padding, Health label | |
| **U2** | 9 | `Button.loading` and progress text | |
| **U3** | 2, 5, 8 | `Header` and `FooterBar` on pushed screens | U2 |
| **U4** | 4, 10, 19 | `PopupCard`, 4 forms, consent, delete, restore, tap outside | |
| **U5** | 3, 13 | `BabyMenu`, `BabyForm`, Edit baby, active-baby fixes (§4.3) | U3 |
| **U6** | 1, 3, 13 | Four tabs, floating bar, tab headers, new Settings, country for all | U5 |
| **U7** | 3 | Pink theme, preview blocks, `onPrimarySoft` | U6 |
| **U8** | 12, 15 to 18 | Calendar, entries before birth, birthdays, conception, upcoming vaccines | U6 |
| **U9** | 14 | Add menu | U4, U6 |
| **U10** | 20 | Splash icon (native rebuild) | U1 to U9 |
| **U11** | | Documents (§4.5), full run on both platforms, real phones | all |

U6 is the largest and breaks the most tests. U7, U8 and U9 are independent of each other.

## 6. Test changes

Each edit goes in the same commit as its task.

### 6.1 Unit tests (`npm test`)

| File | Add | Task |
|---|---|---|
| `lib/calendar.test.ts` | `monthRange`: 10 months before birth to next month, across year ends, born on the 31st. `earliestEntryDate`. Birthdays incl. 29 February. Conception with and without a due date. Vaccine days: today counts, yesterday and logged doses don't. Month heights for 4, 5 and 6 week months | U8 |
| `lib/babies.test.ts` | Editing a non-active baby keeps the active one. Deleting a non-active baby keeps it. Deleting the active one falls back to the first | U5 |
| `lib/delete-baby.test.ts` | `removeBaby` for a non-active baby removes only that baby's rows, files and draft | U5 |
| `lib/multi-baby.test.ts` | Country and leap windows change every baby and nothing else in the row | U6 |
| `lib/compose.test.ts` | `twinsFor`: a twin is offered from 10 months before birth, not earlier | U8 |
| `lib/entry-db.test.ts` | `monthSummary` over several months, with a filter: photo and count per day still right | U8 |
| `lib/theme-override.test.ts` (new) | Stored value → theme: nothing, old `system`, `dark`, `light`, `pink`, garbage. Needs the parsing as a pure function without native imports | U7 |
| `lib/add-menu.test.ts` (new) | Back from each level; every leaf has a route | U9 |

`i18n.test.ts` needs no new case. Its fallback test uses `home.settings`, so keep that key (the tab label can reuse it).

### 6.2 testID map

| Today | After |
|---|---|
| `open-settings` | `tab-settings` |
| `open-health` | `tab-health` |
| `health-back`, `settings-back` | removed |
| `tab-add` | same, then `add-event` or `add-health` → `add-log` / `add-foods` / `add-growth` → `add-log-temperature`… |
| `baby-switch`, `baby-option-N` | same, now always present. New: `baby-edit-N`, `baby-add` |
| `settings-add-baby` | `baby-add` |
| `settings-name`, `-birth-date`, `-due-toggle`, `-due-date`, `-save` | `edit-baby-…` |
| `settings-leaps`, `settings-country`, `settings-reminders` | same, now for all babies |
| `settings-book`, `settings-delete-baby` | `edit-baby-book`, `edit-baby-delete` |
| `settings-theme-system` | removed. New: `settings-theme-pink` |
| `cal-prev`, `cal-next` | removed |
| `cal-month-title` | `cal-month-YYYY-MM`, one per month |
| `cal-filter-X` | same, after opening `cal-filter` |
| (new) | `popup-backdrop`, `edit-baby-back` |

Every other testID and all English text the flows match on stay the same.

### 6.3 Maestro flows (`e2e/*.yaml`)

| Flow | Change | Task |
|---|---|---|
| All that wait for or tap `open-settings` | `tab-settings` | U6 |
| `growth`, `foods`, `doctor-summary`, `health` | `open-health` → `tab-health` | U6 |
| `health` | Drop the `health-back` steps. After `day-health`, expect the Health tab with `health-all-days`; leave, come back, and expect the day filter to be gone | U6 |
| `babies` | One baby: `baby-switch` is now visible, at the start and after the delete. Add through `baby-add`, delete through `baby-edit-1`. **New:** edit and delete a non-active baby, and the active one stays | U5 |
| `settings` | Split. Name goes to a new `edit-baby.yaml`. What stays: country, reminders, leap windows, theme, no Save button | U5, U6 |
| `book` | Open through `baby-switch` → `baby-edit-0` → `edit-baby-book` | U5 |
| `calendar` | Current month visible on open. The birth date's label says birthday. Scroll up to a day before birth, add an entry there, see it. The conception day shows its label. A vaccine day in the future opens and lists names; other future days don't open. Open `cal-filter` before each filter | U8 |
| `onboarding` | `cal-month-title` → id pattern `cal-month-.*` | U8 |
| `babies`, `draft`, `firsts`, `health`, `on-this-day`, `restore`, `search`, `share-card` | After each `tab-add`, tap `add-event` | U9 |
| `feedback` | No scrolling to `feedback-send`; check it's visible as soon as the screen opens | U3 |
| `consent` | Same IDs. Add: tapping outside answers "Not now" and it doesn't ask again | U4 |
| `foods` | Add: tapping outside the form closes it and saves nothing | U4 |
| `export`, `restore`, `reminders` | Navigation only. For `restore`, also check it lands on Home | U6 |
| `age-pill`, `compose`, `home-cards`, `vaccine-banner`, `voice` | No ID changes. Rerun: header, pop-up and bottom padding changed | U4, U6 |

New flows:

| Flow | Covers | Task |
|---|---|---|
| `edit-baby.yaml` | Edit from the menu, empty name blocks Save, name updates in the header of all 4 tabs | U5 |
| `appearance.yaml` | Pick Dark, Light, Pink; the choice is still selected after a restart | U7 |
| `add-menu.yaml` | All 7 ways through the menu, × and tapping outside, Android Back one level at a time, menu closed after returning | U9 |

The edit after `tab-add`, repeated 22 times including the Appium suite:

```yaml
- tapOn: { id: tab-add }
- tapOn: { id: add-event }
- extendedWaitUntil: { visible: { id: compose-note }, timeout: 10000 }
```

**Traps for these edits**

- **The floating bar steals taps.** Maestro counts an element under the bar as visible and taps its centre, which hits a tab. On the 4 main screens use `scrollUntilVisible` with `centerElement: true`.
- **Pop-ups leave the page behind in the tree.** If hiding it (item 10) doesn't work, text matches can hit the wrong screen. Prefer IDs.
- **The calendar only renders nearby months.** Scroll to a month before checking a day in it.
- Some flows tap a title to close the keyboard ("Add a baby", "New entry"). The titles still exist, but moved into the header.

### 6.4 Appium (`e2e/appium/`, real phone)

| File | Change |
|---|---|
| `lib.mjs` | `tappable()` treats anything above 93% of the screen height as safe. Lower it to clear the floating bar on the main screens |
| `real-device.test.mjs` | `open-settings` / `open-health` → tabs. `newEntry()` and the voice test tap `add-event`. The book opens from Edit baby. In the offline test the book is no longer on the same screen as Export |
| `language.test.mjs` | Remove "unsaved name survives a language change" in Settings: no form there any more. Keep it for onboarding. Instead check that the app **stays on Settings** after the change. Change the name through Edit baby |

### 6.5 Checks by hand

On each task with UI, beyond `VALIDATION.md`:

- [ ] All **three** themes, not two (from U7).
- [ ] vi, es and ja: 5-slot bar, two-column Settings rows, header with a long baby name, add menu labels.
- [ ] Largest system font: header, tab labels, calendar opening on the right month.
- [ ] Small phone (360 pt wide) and one with 3-button Android navigation.
- [ ] VoiceOver and TalkBack: pop-ups, add menu and baby dropdown keep focus inside.
- [ ] Reduce Motion on: add menu only fades.
- [ ] App lock while the baby menu, the add menu and a pop-up are open.
- [ ] Reminder tap from the Health and Settings tabs opens Home on the right baby.
- [ ] Keyboard open on every screen with a fixed button, both platforms.

## 7. Round 2: owner feedback (2026-12-27)

Done before the rest of U11's tests. Where an item here differs from §2 to §6, this section wins (it replaces D2's three themes, D5, D10 and item 19 for forms).

| # | Item | Decision |
|---|---|---|
| **F1** | Vaccine banner stays orange in Pink | The `alert*` tokens follow the primary colour. The vaccine *category* colour (dots, chips) stays, so categories keep their meaning |
| **F2** | Baby chevron 1.5x bigger (first asked: 2.5x and an own screen; changed by the owner the same day) | Chevron 18 → 27 pt. The dropdown over the header stays as it was |
| **F3** | Composer: 4 categories, 2 per row, full width | Equal halves |
| **F4** | Composer: fixed header with back, fixed Save, no Cancel | A normal pushed screen, no longer a sheet. **Back keeps the draft**, as a swipe back does, so nothing typed is lost; the draft banner has Discard. Delete stays at the end of the scroll for saved entries |
| **F5** | Photo and voice limits shown; photos fill the row | "Add photos (n/5)"; 3 equal columns over the full width, the add tile is one of them; "Up to 2 min" on the voice row |
| **F6** | Header icon buttons half the size, same icon | Circle 48 → 32 pt with the icon at 20 pt (24 pt would touch the icon). The touch area stays 48 pt through `hitSlop` |
| **F7** | Clear button in inputs | Every single-line input, shown while it has text. Not on multi-line notes: one tap would wipe a long text |
| **F8** | Search: loading first | Spinner until the first load ends; the empty text only when there is really nothing. A failed load ends the spinner too |
| **F9** | Health: even widths | Log / Foods / Growth in three equal parts; the 4 log kinds 2 per row; Add a food and Had a reaction in halves |
| **F10** | Enter moves to the next input; on the last it only closes the keyboard | Pop-up forms, Add/Edit baby, report form. Never saves or sends. Long texts (diary note, report description and steps) keep Enter as a new line |
| **F11** | Tapping outside doesn't close a pop-up that has Cancel | 4 entry forms, delete baby, restore. It closes the keyboard only. Android Back still works as Cancel. Dropdowns, the add menu and the consent card still close on an outside tap |
| **F12** | Settings: Report and Suggestion on one row | Equal halves; Report in the `danger` style |
| **F13** | Photo viewer | `components/PhotoViewer.tsx`: full screen, swipe between photos, pinch and double-tap zoom, close button, "2 of 5". Composer and the report screenshot |
| **F14** | Edit icon | Pen in a square: `square.and.pencil` / `edit_square` |
| **F15** | Appearance: dark/light toggle + primary colour | Left: toggle, colour dropdown under it. Right: one live preview. Colours: orange, pink, light green, each in dark and light (6 token sets). Until the first toggle the mode follows the phone |
| **F16** | Crash report question: Yes is the primary button | `ConsentPrompt`: Yes `primary`, "Not now" stays `ghost`. Nothing is shared until Yes is pressed |
| **F17** | Reminders pop-up in onboarding: bell centred, larger; title and text centred | Tile 44 → 88, icon 22 → 44 (owner, 2026-12-29) |
| **F18** | Splash on Android as large as on iOS, from the start, no animation | The system cuts its own icon to a circle, so that part is blank (background colour only) and ends at the first frame; the window background then shows the picture at 360 until the app is ready. Android 7 to 11: the picture still fades in over 0.4 s. `plugins/withAndroidFullSplash.js` |
| **F19** | Foods: gap between the two buttons and the first card | 16 |

**Stored theme (F15):** one value, `<dark|light|auto>-<orange|pink|green>`. Old values are read as: `dark` → dark-orange, `light` → light-orange, `pink` → light-pink. No migration.

**Build order:** R2-A theme and Settings (F1, F12, F15) · R2-B shared controls, forms, Health, Search, baby menu chevron (F2, F6 to F11, F14) · R2-C composer and photo viewer (F3 to F5, F13). Then one review, both platforms, and the rest of U11.

## 8. Not in this plan

- A "Today" button in the calendar.
- Closing the pop-ups by swiping.
- Any change to the composer beyond how it's opened, its earliest date and round 2 (§7).
