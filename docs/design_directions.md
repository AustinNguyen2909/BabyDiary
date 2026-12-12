# BabyDiary — Design Directions

Four visual styles that fit a calm, memory-first baby app. Each has a palette, type, shapes and a concrete Home-screen example. Pick one as the base; borrow small details from others.

Shared rules for any direction:
- Alert colors (red/orange) **only** for vaccine/health due dates — never for diary.
- Primary actions in the bottom third of the screen (thumb reach, one hand holding baby).
- Tap targets ≥ 48 px, body text ≥ 16 px.
- Automatic warm night mode (late-night feeds).

---

## 1. Soft Pastel (calm & friendly) — *recommended base*

**Feeling:** gentle, safe, nursery-like. Most common in successful baby apps.

| Token | Value |
|---|---|
| Background | `#FFF8F3` warm cream |
| Primary | `#F4A7A3` soft coral |
| Secondary | `#A8D5BA` sage mint |
| Accent | `#B8C5F2` baby blue |
| Text | `#3D3A4B` soft charcoal (never pure black) |
| Alert (vaccine only) | `#E8875B` warm orange |

- **Type:** Rounded sans — *Nunito* or *Quicksand* for titles, *Inter* for body.
- **Shapes:** Large radius cards (20–24 px), pill buttons, soft shadows.
- **Illustration:** Simple flat shapes (clouds, moons, stars) in the palette.

**Example — Home:**
```
┌───────────────────────────────┐
│  Maya  (14 weeks, 3 days)  ⚙  │  ← coral pill
│ ┌───────────────────────────┐ │
│ │ 💉 4-month vaccines in 5d │ │  ← warm orange banner
│ │            [ Log done ]   │ │
│ └───────────────────────────┘ │
│ ┌───────────────────────────┐ │
│ │ ☁ Cause, Effect & Rolling │ │  ← mint card, cloud icon
│ │ What you might notice ⌄   │ │
│ └───────────────────────────┘ │
│  [Safety] [Play] [Health]     │  ← 3 small pastel cards
│  Recent memory  ▢ ▢ ▢         │
│        ( Home )  (+)  ( Cal ) │
└───────────────────────────────┘
```
**Inspiration:** [Ramotion baby tech concept](https://ramotion.com/baby-tech-ui-ux-design-concept), [Dribbble – iOS app for parents](https://www.dribbble.com/shots/20033552-Mobile-IOS-App-for-Parents)

---

## 2. Scrapbook / Journal (warm & nostalgic)

**Feeling:** a paper memory book you'll keep forever. Strong for the Calendar and keepsake parts.

| Token | Value |
|---|---|
| Background | `#F7F1E6` paper |
| Primary | `#C97B63` terracotta |
| Secondary | `#8FA382` olive |
| Text | `#4A3F35` brown ink |

- **Type:** Serif titles — *Fraunces* or *Lora*; a handwritten accent — *Caveat* — for dates and captions.
- **Shapes:** Photos as polaroids with slight tilt (±2°), washi-tape strips, torn-paper dividers.
- **Texture:** Very light paper grain on backgrounds.

**Example — Day detail:**
```
  October 12            ← handwritten font
  Maya was 6 weeks, 2 days old
  ┌────────┐
  │ photo  │ ╱tape╱     "First real smile at
  │        │             grandma 💛"
  └────────┘  ★ Milestone: First Smile
```
**Risk:** can feel busy; keep texture subtle and limit to memory screens.

---

## 3. Clean Minimal (modern & clear)

**Feeling:** Apple Health / Notion-like. Trusted, fast, no noise. Good for health and growth screens.

| Token | Value |
|---|---|
| Background | `#FFFFFF` / `#F5F5F7` |
| Primary | `#5B7CFA` calm blue |
| Category dots | Milestone `#F5B83D`, Health `#4FB3A9`, Diary `#9B8AFB` |
| Text | `#1C1C1E` |

- **Type:** System font (SF Pro / Roboto) — free, readable, supports Dynamic Type.
- **Shapes:** 12 px radius, thin dividers, lots of whitespace, almost no shadows.
- **Icons:** Line icons (SF Symbols / Material Symbols).

**Example — Growth:**
```
  Weight           6.4 kg   ↑ 0.3 kg this month
  ───────────────────────────────────
  [ smooth line on light WHO band ]
  No "percentile rank" headline — chart only on tap.
```
**Risk:** can feel cold for a baby app; add one warm accent color and baby photos to soften.

---

## 4. Night-Soft (dark, low-stimulation)

**Feeling:** designed for 3 am feeds. Use as the automatic night theme of any direction above.

| Token | Value |
|---|---|
| Background | `#1E1B2E` deep plum navy |
| Surface | `#2A2640` |
| Primary | `#E8B4A0` dim peach |
| Text | `#E6E1F0` (not pure white) |

- Lower brightness, no bright whites, slow fade animations.
- Hide non-essential cards at night; show only Quick Add and today's age.

**Example:**
```
  🌙  Maya • 14 weeks
     ( + Quick note )        ← single big soft button
     Last memory: 2h ago
```
**Inspiration:** Maia app adapts day/night modes to reduce eye strain ([Trend Hunter](https://www.trendhunter.com/trends/maia)).

---

## Recommendation

**Soft Pastel (1)** for the whole app + **Scrapbook touches (2)** on Calendar/Day detail/keepsake export + **Night-Soft (4)** as automatic dark mode. Use **Clean Minimal (3)** patterns inside health/growth screens so medical data reads clearly.

## Motion & micro-interactions (all directions)
- Save entry: soft "pop" + light haptic, no confetti overload.
- Milestone saved: one gentle sparkle animation on the calendar day.
- Month-birthday: small balloon/cloud float on Home, once per month.
- Respect "Reduce Motion" setting.

## More inspiration
- [Dribbble – Lullaai baby sleep app](https://dribbble.com/shots/24194393-Lullaai-Baby-Slepp-App)
- [Dribbble – baby app inspiration collection](https://dribbble.com/hteghri/collections/3398789-baby-app-inspiration)
- [Contra – parenting journaling app UI](https://contra.com/p/POXLB7re-parenting-journaling-app-ui-design-and-product-strategy)
- [Nurture app case study (pastel, eye-friendly)](https://anhvu.squarespace.com/nurture)
