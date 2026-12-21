# BabyDiary web

Public website and blog: home, features, privacy policy, support, press kit, in six languages. Astro (static), hosted on Cloudflare Pages.

Built so far (R2.1): tokens, base layout, language routing with SEO tags, stub home. Not deployed. Drafts: `DESIGN.md`, `PROGRESS.md`, `VALIDATION.md`.

## Commands (run from `web/`)
- `npm install`
- `npm run dev` local dev server
- `npm run build` static site into `dist/`
- `npm run preview` serve `dist/`
- `npm run check` types (`astro check`); a missing UI string in any language fails it

## Layout
- `astro.config.mjs`: `site` URL (placeholder, replace with the real domain from R1), i18n, sitemap
- `src/i18n/`: one typed dictionary per language (`en.ts` defines the keys), locale list and nav list
- `src/layouts/Base.astro`: head tags (canonical, hreflang), header, footer
- `src/styles/global.css`: tokens and base styles
