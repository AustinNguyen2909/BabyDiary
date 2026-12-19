import { todayISO } from "./age.ts";

export const MAX_DAYS = 5;

/** Unique, sorted days of the missing files; at most `MAX_DAYS`, `more` says some were left out. */
export function missingDays(missing: { date: string }[]): { days: string[]; more: boolean } {
  const all = [...new Set(missing.map((m) => m.date))].sort();
  return { days: all.slice(0, MAX_DAYS), more: all.length > MAX_DAYS };
}

/** The file is untrusted: an absent or unparsable exportedAt gives null, never an error. */
export function exportDay(exportedAt: string | null): string | null {
  if (!exportedAt) return null;
  const d = new Date(exportedAt);
  return Number.isNaN(d.getTime()) ? null : todayISO(d);
}
