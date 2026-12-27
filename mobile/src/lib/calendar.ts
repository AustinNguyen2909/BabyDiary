// Pure month-grid math on local calendar days; month is 1-12.
import { addDays, addMonths as shiftDate } from "./date.ts";
import { groupByDue, type VaccineItem } from "./vaccines.ts";

const p = (n: number, w = 2) => String(n).padStart(w, "0");
export const dayISO = (y: number, m: number, d: number) => `${p(y, 4)}-${p(m)}-${p(d)}`;

/** Weeks (Monday first) of 7 cells: YYYY-MM-DD, or null for padding. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const dim = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: dim }, (_, i) => dayISO(year, month, i + 1)),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

export function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const i = year * 12 + (month - 1) + delta;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
}

/** Months the calendar lists, ascending: from 10 months before the birth month to next month. */
export function monthRange(birthISO: string, todayISO: string) {
  const from = addMonths(+birthISO.slice(0, 4), +birthISO.slice(5, 7), -10);
  const to = addMonths(+todayISO.slice(0, 4), +todayISO.slice(5, 7), 1);
  return Array.from({ length: (to.year - from.year) * 12 + to.month - from.month + 1 }, (_, i) => addMonths(from.year, from.month, i));
}

/** Diary entries may date from the pregnancy. */
export const PREGNANCY_MONTHS = 10;
export const earliestEntryDate = (birth: string) => shiftDate(birth, -PREGNANCY_MONTHS);

/** The birth date and each yearly one; 29 February falls on 28 February in other years. */
export const isBirthday = (birth: string, date: string) => date >= birth && shiftDate(birth, 12 * (+date.slice(0, 4) - +birth.slice(0, 4))) === date;

/** Estimated, computed when shown, never stored. */
export const conceptionDate = (birth: string, due: string | null) => addDays(due ?? birth, -266);

/** Days from today to the end of next month with a dose due and not logged. Overdue doses stay on the Home banner. */
export function vaccineDays(birth: string, items: VaccineItem[], doneIds: Set<string>, today: string): Map<string, VaccineItem[]> {
  const next = addMonths(+today.slice(0, 4), +today.slice(5, 7), 1);
  const end = dayISO(next.year, next.month, 31); // string comparison only, so a short month is fine
  return new Map(groupByDue(birth, items, doneIds).filter((g) => g.dueDate >= today && g.dueDate <= end).map((g) => [g.dueDate, g.items]));
}

/** The calendar list needs exact heights to open on the current month, so the screen renders these same numbers. */
export const monthTitleHeight = (fontScale: number) => Math.ceil(44 * fontScale);
export const monthHeight = (weeks: number, cell: number, fontScale: number) => monthTitleHeight(fontScale) + weeks * cell;
