import data from "../content/weeks.json" with { type: "json" };
import viWeeks from "../content/i18n/vi/weeks.json" with { type: "json" };
import esWeeks from "../content/i18n/es/weeks.json" with { type: "json" };
import jaWeeks from "../content/i18n/ja/weeks.json" with { type: "json" };
import koWeeks from "../content/i18n/ko/weeks.json" with { type: "json" };
import zhHansWeeks from "../content/i18n/zh-Hans/weeks.json" with { type: "json" };
import type { Lang } from "../i18n/index.ts";

export type FocusCard = { id: string; category: "safety_care" | "play_connection" | "health_routine"; title: string; preview: string; detail: string };
export type WeekWindow = {
  fromWeek: number;
  toWeek: number;
  phase: { isLeapWindow: boolean; title: string; summary: string; notice: string[]; support: string[] };
  focusCards: FocusCard[];
};

export const windows = data as WeekWindow[];

export const windowsByLang: Record<Lang, WeekWindow[]> = {
  en: windows,
  "vi": viWeeks as WeekWindow[],
  "es": esWeeks as WeekWindow[],
  "ja": jaWeeks as WeekWindow[],
  "ko": koWeeks as WeekWindow[],
  "zh-Hans": zhHansWeeks as WeekWindow[],
};

export function weekContent(week: number, lang: Lang = "en"): WeekWindow | null {
  // shortcut: no content after week 52; add toddler windows (53–104) when post-MVP content is written
  const find = (ws: WeekWindow[] | undefined) => ws?.find((w) => week >= w.fromWeek && week <= w.toWeek);
  return find(windowsByLang[lang]) ?? find(windows) ?? null;
}
