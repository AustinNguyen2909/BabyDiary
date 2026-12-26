import { translate, type Lang } from '../i18n/index.ts';

// Pure calendar-day age math. All dates are 'YYYY-MM-DD'; math is done in UTC so DST never shifts a day.

export type Age =
  | { kind: 'weeks'; totalDays: number; weeks: number; days: number }
  | { kind: 'months'; months: number; weeks: number };

const DAY_MS = 86_400_000;

function parse(iso: string): [number, number, number] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (m) {
    const [y, mo, d] = [+m[1], +m[2], +m[3]];
    const t = new Date(Date.UTC(y, mo - 1, d));
    if (t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d) return [y, mo, d];
  }
  throw new Error("Invalid date: expected a real YYYY-MM-DD"); // no values in messages: a crash report would carry them
}

const utc = (y: number, mo: number, d: number) => Date.UTC(y, mo - 1, d);
const daysInMonth = (y: number, mo: number) => new Date(Date.UTC(y, mo, 0)).getUTCDate();

export function todayISO(now: Date = new Date()): string {
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(now.getFullYear(), 4)}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((utc(...parse(to)) - utc(...parse(from))) / DAY_MS);
}

export function ageOn(birth: string, on: string): Age {
  const totalDays = daysBetween(birth, on);
  if (totalDays < 0) throw new Error("Date is before birth");
  const [by, bm, bd] = parse(birth);
  const [oy, om, od] = parse(on);

  let months = (oy - by) * 12 + (om - bm);
  // A birth day missing from the month (e.g. 31st in Feb) is reached on that month's last day.
  if (od < bd && od !== daysInMonth(oy, om)) months--;
  if (months < 12) {
    return { kind: 'weeks', totalDays, weeks: Math.floor(totalDays / 7), days: totalDays % 7 };
  }
  const ay = by + Math.floor((bm - 1 + months) / 12);
  const am = ((bm - 1 + months) % 12) + 1;
  const anniversary = utc(ay, am, Math.min(bd, daysInMonth(ay, am)));
  return { kind: 'months', months, weeks: Math.floor((utc(oy, om, od) - anniversary) / DAY_MS / 7) };
}

export function formatAge(age: Age, lang: Lang = 'en'): string {
  const n = (key: 'age.week' | 'age.day' | 'age.month', count: number) => translate(lang, key, { count });
  const parts =
    age.kind === 'weeks'
      ? [age.weeks && n('age.week', age.weeks), age.days && n('age.day', age.days)]
      : [n('age.month', age.months), age.weeks && n('age.week', age.weeks)];
  return parts.filter(Boolean).join(translate(lang, 'age.sep')) || n('age.day', 0);
}

export function adjustedAgeOn(dueDate: string, on: string): Age {
  return ageOn(dueDate, daysBetween(dueDate, on) < 0 ? dueDate : on); // clamp to 0 days before due date
}

export function isAdjustedAgeEligible(birth: string, due: string): boolean {
  return Math.abs(daysBetween(birth, due)) >= 21;
}

export function currentWeek(birth: string, on: string): number {
  return Math.max(0, Math.floor(daysBetween(birth, on) / 7)); // pre-birth/pre-due dates map to week 0
}

// Which age the home pill shows; the stored "adjusted" flag is ignored unless the baby is eligible.
export function pillAge(birth: string, due: string | null, showAdjusted: boolean, on: string): { age: Age; adjusted: boolean; eligible: boolean } {
  const eligible = !!due && isAdjustedAgeEligible(birth, due);
  const adjusted = eligible && showAdjusted;
  return { age: adjusted ? adjustedAgeOn(due!, on) : ageOn(birth, on), adjusted, eligible };
}
