// Pure i18n logic: no React Native / Expo imports, so it runs under `node --test`. The device binding lives in device.ts.
import { en } from "./locales/en.ts";
import { es } from "./locales/es.ts";
import { ja } from "./locales/ja.ts";
import { ko } from "./locales/ko.ts";
import { vi } from "./locales/vi.ts";
import { zhHans } from "./locales/zh-Hans.ts";

export type Lang = "en" | "vi" | "es" | "ja" | "ko" | "zh-Hans";
type Keys = keyof typeof en;
/** Translation key; plural pairs `x_one` / `x_other` are addressed as `x` and need a `count` param. */
export type TKey = Keys extends infer K ? (K extends `${infer B}_${"one" | "other"}` ? B : K) : never;
export type Params = Record<string, string | number>;

export const DICTS: Record<Lang, Record<Keys, string>> = { en, vi, es, ja, ko, "zh-Hans": zhHans };

type LocaleLike = { languageCode?: string | null; languageScriptCode?: string | null; regionCode?: string | null };

/** First supported language in the user's preference order, else English. Traditional Chinese is unsupported, so it is skipped. */
export function resolveLang(locales: readonly LocaleLike[]): Lang {
  for (const l of locales) {
    const code = l.languageCode;
    if (code === "zh") {
      const simplified = l.languageScriptCode ? l.languageScriptCode === "Hans" : !l.regionCode || l.regionCode === "CN" || l.regionCode === "SG";
      if (simplified) return "zh-Hans";
    } else if (code === "vi" || code === "es" || code === "ja" || code === "ko" || code === "en") return code;
  }
  return "en";
}

/** Each language in its own name (endonym), so a reader finds theirs whatever the app is showing. */
export const LANG_NAMES: Record<Lang, string> = { en: "English", vi: "Tiếng Việt", es: "Español", ja: "日本語", ko: "한국어", "zh-Hans": "简体中文" };
/** Default vaccine-schedule country for a language. English is spoken in several, so the phone region breaks the tie. */
export function countryForLang(lang: Lang, region: string | null | undefined): string {
  if (lang === "vi") return "VN";
  if (lang === "en" && (region === "US" || region === "GB" || region === "AU")) return region;
  return "WHO";
}
export const isLang = (v: unknown): v is Lang => typeof v === "string" && Object.hasOwn(LANG_NAMES, v);

export function translate(lang: Lang, key: TKey, params?: Params): string {
  let k: string = key;
  if (typeof params?.count === "number") {
    // No Intl.PluralRules (Hermes may lack it): one for exactly 1, other for everything else.
    const pk = `${key}_${params.count === 1 ? "one" : "other"}`;
    if (pk in en) k = pk;
  }
  const dict = DICTS[lang] as Record<string, string | undefined>;
  const s = dict[k] ?? (en as Record<string, string>)[k] ?? k;
  return s.replace(/\{(\w+)\}/g, (m, name: string) => (params && name in params ? String(params[name]) : m));
}

/** Locale-aware date from a 'YYYY-MM-DD' string, formatted in UTC so the day never shifts. */
export function formatDate(lang: Lang, iso: string, opts: Intl.DateTimeFormatOptions): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat(lang, { ...opts, timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Short weekday names, Monday first (matches monthGrid). */
export const weekdayNames = (lang: Lang) =>
  Array.from({ length: 7 }, (_, i) => formatDate(lang, `2024-01-0${i + 1}`, { weekday: "short" })); // 2024-01-01 is a Monday
