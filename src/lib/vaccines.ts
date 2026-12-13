import { daysBetween } from "./age.ts";
import us from "../content/vaccines/US_CDC.json" with { type: "json" };
import vn from "../content/vaccines/VN_MOH.json" with { type: "json" };
import uk from "../content/vaccines/UK_NHS.json" with { type: "json" };
import au from "../content/vaccines/AU_NIP.json" with { type: "json" };

export type VaccineItem = { id: string; name: string; ageWeeks: number; windowWeeks: number };
export type VaccineSchedule = { source: string; retrieved: string; items: VaccineItem[] };
export type DueGroup = { dueDate: string; items: VaccineItem[]; overdue: boolean };

// shortcut: no schedule for "Other" until the WHO Table 1 recommendations are sourced (who.int blocks automated fetches)
const SCHEDULES = new Map<string, VaccineSchedule>([["US", us], ["VN", vn], ["GB", uk], ["AU", au]]);
export const scheduleFor = (country: string): VaccineSchedule | null => SCHEDULES.get(country) ?? null;

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// Always the chronological birth date: vaccine schedules follow birth age, not due date.
export const dueDate = (birth: string, item: VaccineItem) => addDays(birth, item.ageWeeks * 7);

function groupByDue(birth: string, items: VaccineItem[], doneIds: Set<string>) {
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
