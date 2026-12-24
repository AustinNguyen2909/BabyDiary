import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  // TODO R1: replace with the real domain. The only place the site URL lives.
  site: 'https://babydiary.pages.dev',
  output: 'static',
  trailingSlash: 'always',
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'vi', 'es', 'ja', 'ko', { path: 'zh-hans', codes: ['zh-Hans'] }],
    routing: { prefixDefaultLocale: false },
  },
  integrations: [
    sitemap({
      i18n: {
        defaultLocale: 'en',
        locales: { en: 'en', vi: 'vi', es: 'es', ja: 'ja', ko: 'ko', 'zh-hans': 'zh-Hans' },
      },
    }),
  ],
});
