import { daysBetween } from "./age.ts";
import us from "../content/vaccines/US_CDC.json" with { type: "json" };
import vn from "../content/vaccines/VN_MOH.json" with { type: "json" };
import uk from "../content/vaccines/UK_NHS.json" with { type: "json" };
import au from "../content/vaccines/AU_NIP.json" with { type: "json" };
import viVaccines from "../content/i18n/vi/vaccines.json" with { type: "json" };
import esVaccines from "../content/i18n/es/vaccines.json" with { type: "json" };
import jaVaccines from "../content/i18n/ja/vaccines.json" with { type: "json" };
import koVaccines from "../content/i18n/ko/vaccines.json" with { type: "json" };
import zhHansVaccines from "../content/i18n/zh-Hans/vaccines.json" with { type: "json" };
import type { Lang } from "../i18n/index.ts";

export type VaccineItem = { id: string; name: string; ageWeeks: number; windowWeeks: number };
export type VaccineSchedule = { source: string; retrieved: string; items: VaccineItem[] };
export type DueGroup = { dueDate: string; items: VaccineItem[]; overdue: boolean };

// shortcut: no schedule for "Other" until the WHO Table 1 recommendations are sourced (who.int blocks automated fetches)
/** Countries offered in onboarding and Settings; "WHO" is shown as "Other". */
export const COUNTRIES = ["US", "GB", "VN", "AU", "WHO"];
const SCHEDULES = new Map<string, VaccineSchedule>([["US", us], ["VN", vn], ["GB", uk], ["AU", au]]);
export const vaccineNames: Record<Exclude<Lang, "en">, Record<string, string>> = {
  "vi": viVaccines,
  "es": esVaccines,
  "ja": jaVaccines,
  "ko": koVaccines,
  "zh-Hans": zhHansVaccines,
};

export function scheduleFor(country: string, lang: Lang = "en"): VaccineSchedule | null {
  const s = SCHEDULES.get(country);
  if (!s || lang === "en") return s ?? null;
  const names = vaccineNames[lang];
  return { ...s, items: s.items.map((i) => ({ ...i, name: names[i.id] ?? i.name })) };
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// Always the chronological birth date: vaccine schedules follow birth age, not due date.
export const dueDate = (birth: string, item: VaccineItem) => addDays(birth, item.ageWeeks * 7);

export function groupByDue(birth: string, items: VaccineItem[], doneIds: Set<string>) {
  const m = new Map<string, VaccineItem[]>();
  for (const it of items) {
    if (doneIds.has(it.id)) continue;
    const k = dueDate(birth, it);
    m.set(k, [...(m.get(k) ?? []), it]);
  }
  return [...m].map(([date, its]) => ({ dueDate: date, items: its })).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function bannerGroup(birth: string, items: VaccineItem[], doneIds: Set<string>, today: string): DueGroup | null {
  const g = groupByDue(birth, items, doneIds).find((x) => daysBetween(today, x.dueDate) <= 14);
  return g ? { ...g, overdue: g.dueDate < today } : null;
}

export function upcomingReminderDates(birth: string, items: VaccineItem[], doneIds: Set<string>, today: string, maxDates = 10) {
  return groupByDue(birth, items, doneIds)
    .filter((x) => x.dueDate > today) // reminders fire before the due date, so today's doses need none
    .slice(0, maxDates)
    .map((x) => ({ dueDate: x.dueDate, names: x.items.map((i) => i.name) }));
}
