# App icon and splash: brief and Gemini prompts

Status: draft, 2026-12-20. Replaces the placeholder moon-and-star icon from W8.2 (`mobile/assets/images/`).

## 1. What similar apps do (and where we can stand out)

Looked at the App Store listings of baby journal apps (Tinybeans, Baby Journal Connect, The Days We Keep, Zeitarc, KidBase, MimiLog, Milestones, Baby Diaries, Nestling Notes, Bloomtale, Mango Baby).

- **The category looks alike.** Most icons are a pastel baby face, a footprint, a pacifier, a heart or a photo frame, on white, pink, blue or yellow. In a search results grid they blur together.
- **Privacy is now a selling point.** Zeitarc ("private by default"), KidBase ("no ads or tracking") and MimiLog ("on your phone, nowhere else") all lead with it. It's our main promise too, so the icon should feel calm and personal, like a keepsake, not playful or loud.
- **Few use a dark background.** A deep plum night background (our Dusk `bg`) with a warm peach mark stands out next to pastel-on-white icons. It also ties in with the "2 AM feed" mood of the Dusk & Lullaby design.
- **Faces with detail don't work small.** Eyes, mouths and hair turn to noise at 29–40 pt (Settings, Spotlight, notifications). One bold silhouette works; a drawn scene doesn't.
- **Mango Baby offers 10 alternate icons.** That's a cheap later extra (`expo-alternate-app-icons`), not needed for launch.

## 2. Concept: a baby and a notebook

Your direction is "a baby and a notebook". Four ways to draw it, best first:

| # | Concept | Why | Risk |
|---|---|---|---|
| **A (recommended)** | **Sleeping baby curled on an open notebook.** A swaddled baby, drawn as one rounded shape (head + bundle), lies across the two open pages. A ribbon bookmark hangs from the spine. A small crescent moon or star sits above. | Says "baby" and "diary" at once; the sleeping pose and the moon keep the lullaby mood; reads at small size as "a round shape on a book" | Needs the baby to stay a simple shape, with no face detail |
| B | **Journal cover with a baby silhouette.** A closed notebook seen from the front, a strap or ribbon bookmark, and a simple baby head with one curl of hair cut out of the cover | Very readable; strong single shape; easy monochrome version | Looks more like a "book" app if the baby shape is too small |
| C | **Crescent moon as a cradle and a page.** The crescent (keeps the current icon) holds a sleeping baby, and its lower edge curls like a turning page | Keeps the current brand; most "Lullaby" | The notebook idea is the weakest here |
| D | **Baby footprint on a notebook page** | Instantly "baby" | Footprints are everywhere in this category; least distinctive |

**Recommendation: A, with C as the fallback.** Generate A and B, then pick at real size (see 5).

## 3. Colours (from `mobile/DESIGN.md`)

| Role | Hex | Token |
|---|---|---|
| Icon background (night) | `#171524` | Dusk `bg` |
| Notebook / page | `#ECE7F5` | Dusk `text` (warm off-white) |
| Baby / main shape | `#EBB096` | Dusk `primary` (candlelit peach) |
| Accent: moon, star, bookmark | `#E8C27A` | `catMilestone` (starlight gold) |
| Quiet accent (optional) | `#8FB8A6` | `secondary` (moonlight sage) |
| Splash background, light mode | `#F7F4F1` | Dawn `bg` |

Rules: at most 3 colours plus the background; no gradients beyond a very soft one on the background; no text or letters; no pure black or pure white.

## 4. What each file must be

| File (`mobile/assets/images/`) | Size | Content | Notes |
|---|---|---|---|
| `icon.png` (iOS + store) | 1024×1024 | Full art on the `#171524` background | No transparency, no rounded corners (iOS masks it). Mark fills about 60–70% of the width |
| `android-icon-foreground.png` | 1024×1024 (shown as 108 dp) | The mark only, transparent background | Keep the whole mark inside the **centre 66%** circle: launchers crop the rest |
| `android-icon-background.png` | 1024×1024 | Flat `#171524` | Already correct; keep |
| `android-icon-monochrome.png` | 1024×1024 | The mark as one flat white shape, transparent background | Android 13+ themed icons recolour it |
| `splash-icon.png` | 1024×1024 | The mark only, transparent background | Shown at 120 px wide on `#171524` (dark) and `#F7F4F1` (light), so it must read on both |
| `favicon.png` | 48×48 | Reduced from `icon.png` | For the website too |

**Gemini can't make transparent PNGs.** Google's guidance is to generate on a flat background and remove it afterwards. So generate the mark on a flat solid colour that isn't used in the art (pure `#00FF00` green works), then remove it (Photoshop / Figma / `rembg`), and check the edges at 100% zoom. Painted "checkerboard" backgrounds are fake transparency: don't use them.

## 5. Gemini prompts

Use Gemini image generation (Nano Banana / Nano Banana Pro), one prompt per chat. Ask for 3–4 variations, then refine the best one in the same chat ("keep everything, but make the baby rounder", and so on). Gemini keeps the design when you edit step by step.

### 5.1 Main app icon, concept A

```
Design a mobile app icon for "BabyDiary", a private baby journal app for parents.

Subject: a tiny newborn baby, sleeping, wrapped in a swaddle, curled up across the two pages of an open notebook. The baby is drawn as one simple rounded shape (head and swaddle bundle), seen from the side, eyes closed as two small curved lines, no other facial detail. A ribbon bookmark hangs down from the spine of the notebook. A small crescent moon floats above the top right corner of the book.

Style: flat vector illustration, minimal, soft rounded geometry, thick confident shapes, no outlines or very soft ones, no texture, no gradients except a barely visible soft glow behind the book. Calm, warm, cozy, bedtime mood. Looks premium and modern, like an Apple Design Award app, not cartoonish or childish.

Colours, use only these: background deep plum night #171524; notebook pages warm off-white #ECE7F5; baby and swaddle candlelit peach #EBB096; crescent moon and bookmark starlight gold #E8C27A.

Composition: square 1024x1024, the book and baby centred and filling about 65% of the width, generous empty space around them. Full-bleed flat background, square corners (no rounded corners, no device frame, no drop shadow around the icon). No text, no letters, no watermark.

The design must stay recognisable when shrunk to 40x40 pixels.
```

### 5.2 Main app icon, concept B

```
Design a mobile app icon for "BabyDiary", a private baby journal app for parents.

Subject: a closed hardcover journal seen straight from the front, slightly rounded corners, with a ribbon bookmark coming out of the bottom and a small elastic strap on the right side. In the centre of the cover, a simple silhouette of a baby's head in profile with one small curl of hair on top, like a cameo. A tiny four-pointed star above the baby's head.

Style: flat vector illustration, minimal, bold simple shapes, no outlines, no texture, no gradients. Calm, warm, keepsake feeling. Premium and modern, not cartoonish.

Colours, use only these: background deep plum night #171524; journal cover candlelit peach #EBB096; baby silhouette and star warm off-white #ECE7F5; bookmark and strap starlight gold #E8C27A.

Composition: square 1024x1024, journal centred, filling about 60% of the width. Full-bleed flat background, square corners, no device frame, no drop shadow. No text, no letters, no watermark.

The design must stay recognisable when shrunk to 40x40 pixels.
```

### 5.3 Fallback, concept C

```
Design a mobile app icon for "BabyDiary", a calm baby journal app.

Subject: a large crescent moon shaped like a cradle, holding a tiny sleeping swaddled baby drawn as one simple rounded shape with closed eyes as two curved lines. The bottom edge of the crescent curls up slightly like the corner of a turning page of a notebook. One small four-pointed star in the upper right.

Style: flat vector, minimal, soft rounded shapes, no outlines, no texture, no gradients. Bedtime lullaby mood, premium and modern.

Colours, only: background #171524; crescent moon #EBB096; baby #ECE7F5; star #E8C27A.

Square 1024x1024, centred, about 65% of the width. Full-bleed flat background, square corners, no frame, no shadow, no text.
```

### 5.4 After you pick a design: the other files

Do these in the **same chat** as the chosen icon, so the shapes stay identical.

**Android foreground and splash mark** (one image serves both):
```
Using exactly the same illustration as the chosen icon (same shapes, same colours, same proportions), create a version with only the illustration (book, baby, moon) on a flat solid pure green #00FF00 background, so the background can be removed. Remove the night background and any glow. Square 1024x1024. Make the illustration smaller so that all of it fits inside a centred circle 60% of the image width; leave everything outside that circle empty green. No shadow on the green.
```

**Android monochrome (themed icons):**
```
Same illustration again, converted to a single flat silhouette: every part solid white #FFFFFF, small gaps (2–3% of the width) where shapes overlap so they stay readable, on a flat pure green #00FF00 background. Fits inside a centred circle 60% of the width. No shading, no outlines, no other colours.
```

**Check the splash mark on the light background:** put the transparent mark on `#F7F4F1`. If the off-white pages disappear, ask: "same illustration, but give the notebook pages a thin #CFC5BC outline".

### 5.5 Store feature graphic (Google Play, 1024×500), optional

```
Wide banner 1024x500 for "BabyDiary". Left half: the same icon illustration (book, sleeping baby, crescent moon), large. Right half: empty space for a headline (do not draw any text). Background deep plum night #171524 with a few tiny scattered stars in #E8C27A at low opacity. Flat vector, minimal, calm. No text, no letters, no watermark.
```

## 6. Check before using it

- [ ] View `icon.png` at 1024, 180, 120, 60 and 40 px. At 40 px you can still tell it's a baby on a book.
- [ ] Put it on a phone home screen next to other apps, in light and dark wallpaper (iOS 26 also shows dark and tinted styles).
- [ ] Android: run it through a circle, squircle and rounded-square mask (Android Studio Image Asset preview): nothing important cropped.
- [ ] Monochrome: themed icon on Android 13+ looks right.
- [ ] Splash: readable on `#171524` and `#F7F4F1`.
- [ ] No text, no stray marks, no fake transparency, edges clean after background removal.
- [ ] Not similar to another app's icon (search the App Store and Play for "baby diary" and "baby journal").
- [ ] Gemini images carry an invisible SynthID watermark. That's allowed in the stores; just keep the source files.
- [ ] After replacing files: `npx expo prebuild --clean`, rebuild both platforms, and look at the launcher, the splash in Dusk and Dawn, and the notification icon.
