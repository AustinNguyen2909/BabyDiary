// Pure month-grid math on local calendar days; month is 1-12.

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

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
