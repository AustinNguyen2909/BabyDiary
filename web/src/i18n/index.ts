import { en, type Dict } from './en';
import { vi } from './vi';
import { es } from './es';
import { ja } from './ja';
import { ko } from './ko';
import { zhHans } from './zhHans';

// path = URL segment (astro.config i18n), lang = BCP 47 for <html lang> and hreflang.
export const locales = [
  { path: 'en', lang: 'en', name: 'English' },
  { path: 'vi', lang: 'vi', name: 'Tiếng Việt' },
  { path: 'es', lang: 'es', name: 'Español' },
  { path: 'ja', lang: 'ja', name: '日本語' },
  { path: 'ko', lang: 'ko', name: '한국어' },
  { path: 'zh-hans', lang: 'zh-Hans', name: '简体中文' },
] as const;
export type LocalePath = (typeof locales)[number]['path'];

export const dictionaries: Record<LocalePath, Dict> = {
  en, vi, es, ja, ko, 'zh-hans': zhHans,
};

// English lives at the root; the others under /<path>/.
export const localePrefix = (p: LocalePath) => (p === 'en' ? '/' : `/${p}/`);
// Single nav list; R2.2 builds these routes.
export const nav = [
  { key: 'navFeatures', slug: 'features/' },
  { key: 'navBlog', slug: 'blog/' },
  { key: 'navSupport', slug: 'support/' },
] as const;
