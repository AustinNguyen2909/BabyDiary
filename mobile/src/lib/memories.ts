import { addMonths } from "./book.ts";

/** Look-back dates for "on this day": 1, 3, 6 months, then every year, never before birth. A date clamped to a shorter month is skipped, so one past day never repeats on consecutive days. */
export function onThisDayDates(today: string, birth: string): { date: string; months: number }[] {
  const day = today.slice(8);
  const out: { date: string; months: number }[] = [];
  for (const n of [1, 3, 6]) push(n);
  for (let n = 12; push(n); n += 12);
  return out;

  function push(n: number) {
    const date = addMonths(today, -n);
    if (date < birth) return false;
    if (date.slice(8) === day) out.push({ date, months: n });
    return true;
  }
}

/** The oldest match with a photo, else the oldest match. */
export function pickMemory<T extends { date: string; photo: string | null }>(matches: T[]): T | null {
  const oldest = (l: T[]) => l.reduce<T | null>((a, m) => (!a || m.date < a.date ? m : a), null);
  return oldest(matches.filter((m) => m.photo)) ?? oldest(matches);
}

/** n when today is the n-month birthday (monthly to 24, then yearly), else null. A birth on the 29th-31st lands on the month's last day (addMonths). */
export function monthBirthday(birth: string, today: string): number | null {
  for (let n = 1; addMonths(birth, n) <= today; n += n < 24 ? 1 : 12) if (addMonths(birth, n) === today) return n;
  return null;
}
