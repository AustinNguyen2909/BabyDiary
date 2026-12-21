# Validation: BabyDiary website and blog (draft)

A task is done only when every applicable check passes and is logged below. Run from `web/`. Commands are drafts until the Astro project exists.

| # | Check | Command | When |
|---|---|---|---|
| 1 | Types and content | `npx astro check` | every task |
| 2 | Build | `npm run build` (no warnings about missing pages or images) | every task |
| 3 | Review | `../scripts/review.sh "<task>"` → `approve` or only minor findings | every task |
| 4 | Links | link checker on the built site (internal links and store links) | every task that adds or moves pages |
| 5 | SEO | `sitemap.xml` lists every page in every language; each page has `title`, `description`, canonical, `hreflang` for all six languages and `x-default`; structured data passes Google's Rich Results Test | pages and templates |
| 6 | Lighthouse | mobile, on the preview deploy: Performance ≥ 90, Accessibility ≥ 95, SEO ≥ 95, Best practices ≥ 95 | templates, before each release |
| 7 | Design and language | screenshots in Dawn and Dusk, at 375 px and 1280 px, in English, Vietnamese and one of ja/ko/zh-Hans: no overflow, no English left | any UI change |
| 8 | Privacy | no cookies, no third-party scripts except Cloudflare Web Analytics and Turnstile on the support form | every release |

## History
| Date | Task | Checks | Result |
|---|---|---|---|
| 2026-12-21 | R2.1 Astro skeleton | 1 `astro check` 0 errors, 2 build 6 pages, 3 review approve (1 minor fixed: language menu anchored left on phones), 5 lang/canonical/hreflang/x-default on all 6 pages + sitemap, 7 Chrome at 375 px (en, ja, vi) and 1280 px: no overflow, 8 no scripts or cookies | Pass. Dawn not seen by eye (the Mac is in dark mode); CSS checked |
