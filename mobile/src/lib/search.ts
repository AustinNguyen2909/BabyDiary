import { addMonths } from "./book.ts";

export type SearchItem = { date: string; category: string; note: string | null; milestone_tag: string | null };

/** Case- and accent-insensitive form: "Bà" and "ba" match, "đ" and "d" match. */
export const fold = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").replace(/[đĐ]/g, "d").toLowerCase();

/** Whole months from birth to today (month n runs [birth + n months, birth + n+1 months)). */
export function monthsOfLife(birth: string, today: string): number {
  let n = 0;
  while (addMonths(birth, n + 1) <= today) n++;
  return n;
}

/** query matches the note or the milestone label; category "all" and month null match everything. label turns a milestone tag into text in the app language. */
export function filterEntries<T extends SearchItem>(
  items: T[],
  o: { query: string; category: string; month: number | null; birth: string; label: (tag: string) => string },
): T[] {
  const q = fold(o.query.trim());
  const from = o.month === null ? "" : addMonths(o.birth, o.month);
  const to = o.month === null ? "" : addMonths(o.birth, o.month + 1);
  return items.filter(
    (e) =>
      (o.category === "all" || e.category === o.category) &&
      (o.month === null || (e.date >= from && e.date < to)) &&
      (!q || fold(e.note ?? "").includes(q) || (!!e.milestone_tag && fold(o.label(e.milestone_tag)).includes(q))),
  );
}
