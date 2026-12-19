# Design: BabyDiary website and blog (draft)

> Draft, 2026-12-19. Not built yet (pre-release steps R2 and R10 in `../docs/prerelease_plan.md`). Brand tokens come from `../mobile/DESIGN.md`; this file covers only what is different on the web.

## 1. Purpose
Bring parents in from search and the stores, show what the app does, and host the privacy policy and support pages the stores require. Calm and honest, like the app: no pop-ups, no countdowns, no "only today" offers.

## 2. Tokens on the web
- CSS custom properties with the app's token names: `--bg`, `--surface`, `--surface-alt`, `--surface-high`, `--border`, `--text`, `--text-muted`, `--primary`, `--on-primary`, `--primary-soft`, `--secondary`, `--secondary-soft`, `--danger`, `--cat-diary`, `--cat-milestone`, `--cat-vaccine`, `--cat-health`. Values copied from `../mobile/DESIGN.md` §2.
- **Dawn (light) by default**, Dusk (dark) with `prefers-color-scheme: dark`. No manual toggle at first.
- Radii `sm 12 · md 16 · lg 22 · xl 28 · pill 9999` px; spacing on the 4 px grid (`../mobile/DESIGN.md` §4).

## 3. Typography
- Plus Jakarta Sans, self-hosted (`woff2`, `font-display: swap`), weights 400, 500, 600, 700 only. CJK and Vietnamese fall back to system fonts (`"Hiragino Sans"`, `"Apple SD Gothic Neo"`, `"PingFang SC"`, `system-ui`).
- Scale: app roles, larger for the web: `display` 40/48 (hero, mobile 32/40), `title` 28/36, `section` 22/30, `body` 18/30 on blog posts and 16/24 elsewhere, `caption` 14/20, `eyebrow` 12/16 uppercase.
- Blog text column ≤ 680 px (about 65 characters).

## 4. Layout
- Mobile first; page max width 1120 px; breakpoints 640 and 1024 px.
- Header: logo, Features, Blog, Support, language menu (six languages), "Get the app" button. Footer: privacy, support, press kit, languages, store badges.
- Every page shows the iOS Smart App Banner (meta tag) and links to both stores.

## 5. Page templates
| Template | Contents |
|---|---|
| Home | Hero (one line + phone screenshot in Dusk and Dawn), three feature cards, "Private: stays on your phone" section, store badges, FAQ |
| Feature | One feature per page, screenshots, short how-to, link to the store |
| Blog post | Title, date, reading time, text column, one image per section at most, "Try BabyDiary" card at the end, related posts |
| Blog list | Cards, newest first, filter by topic |
| Legal / support | Plain text column; support page has the report form (posts to `../backend`, Turnstile) |
| Press kit | Icon, screenshots per language, short and long description, download zip |

## 6. Components
Buttons (pill, primary = `--primary`), store badges (official artwork only), feature card (`--surface`, radius `lg`), FAQ (`<details>`), language menu (native `<select>` on mobile), screenshot frame, blog card, notice (for "not medical advice" lines).

## 7. Images
Screenshots from real builds in each language; AVIF/WebP with `srcset`; width and height set to stop layout shift; no stock photos of babies' faces.

## 8. Accessibility and speed
WCAG 2.2 AA; visible focus ring (`--primary`, 2 px); `lang` on every page; no JavaScript needed to read any page (Astro, no client islands unless a component needs one). Budget: LCP < 2.5 s on 4G, CLS < 0.1, < 50 kB JavaScript per page.

## 9. Open
Domain; logo lockup for the web; whether blog posts are written first in English or Vietnamese.
