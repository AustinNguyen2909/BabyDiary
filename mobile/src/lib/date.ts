// Date math on 'YYYY-MM-DD', in UTC so DST never shifts a day. Imports nothing, so any lib file can use it.
const p2 = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${String(d.getUTCFullYear()).padStart(4, "0")}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
const parts = (s: string) => s.split("-").map(Number) as [number, number, number];

/** birth + n months; a day missing from the target month (31st, Feb 29) lands on that month's last day. */
export function addMonths(date: string, n: number): string {
  const [y, m, d] = parts(date);
  const idx = y * 12 + (m - 1) + n;
  const ty = Math.floor(idx / 12);
  const tm = idx % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(ty, tm, Math.min(d, last))));
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = parts(date);
  return iso(new Date(Date.UTC(y, m - 1, d + n)));
}
