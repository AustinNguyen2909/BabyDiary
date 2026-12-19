// Growth log: stores what the parent measured, in metric (g, mm). Never compares it with anything.
import { daysBetween } from "./age.ts";

export type Measure = "weight" | "length" | "head";
export const MEASURES: Measure[] = ["weight", "length", "head"];
export type Units = "metric" | "imperial";

export type Growth = { id: string; baby_id: string; date: string; weight_g: number | null; length_mm: number | null; head_mm: number | null; note: string | null };

type P = (string | number | null)[];
type Db = {
  runAsync(sql: string, ...params: P): Promise<unknown>;
  getAllAsync<T>(sql: string, ...params: P): Promise<T[]>;
  getFirstAsync<T>(sql: string, ...params: P): Promise<T | null>;
};

export const addGrowth = (db: Db, g: Growth) =>
  db.runAsync("INSERT INTO growth (id, baby_id, date, weight_g, length_mm, head_mm, note) VALUES (?, ?, ?, ?, ?, ?, ?)", g.id, g.baby_id, g.date, g.weight_g, g.length_mm, g.head_mm, g.note);

export const updateGrowth = (db: Db, g: Growth) =>
  db.runAsync("UPDATE growth SET date = ?, weight_g = ?, length_mm = ?, head_mm = ?, note = ? WHERE id = ? AND baby_id = ?", g.date, g.weight_g, g.length_mm, g.head_mm, g.note, g.id, g.baby_id);

export const deleteGrowth = (db: Db, id: string) => db.runAsync("DELETE FROM growth WHERE id = ?", id);

export const getGrowth = (db: Db, id: string) => db.getFirstAsync<Growth>("SELECT * FROM growth WHERE id = ?", id);

/** Newest first, ties newest added first. */
export const listGrowth = (db: Db, babyId: string) =>
  db.getAllAsync<Growth>("SELECT * FROM growth WHERE baby_id = ? ORDER BY date DESC, rowid DESC", babyId);

export const valueOf = (g: Growth, m: Measure) => (m === "weight" ? g.weight_g : m === "length" ? g.length_mm : g.head_mm);

const G_PER_LB = 453.59237;
const MM_PER_IN = 25.4;

/** Parses "3,5" or "3.5". Null unless it is a positive plain number. */
export function parseNum(s: string): number | null {
  const v = s.trim().replace(",", ".");
  if (!/^\d{1,4}(\.\d{1,3})?$/.test(v)) return null;
  const n = Number(v);
  return n > 0 ? n : null;
}

/** Typed value in the chosen unit to g or mm (whole numbers). */
export function toMetric(m: Measure, units: Units, v: number): number {
  if (m === "weight") return Math.round(units === "metric" ? v * 1000 : v * G_PER_LB);
  return Math.round(units === "metric" ? v * 10 : v * MM_PER_IN);
}

/** Typed text to g or mm: null when empty, unparseable or rounding to 0 (never write 0). */
export function metricOf(m: Measure, units: Units, text: string): number | null {
  const v = parseNum(text);
  const n = v === null ? 0 : toMetric(m, units, v);
  return n > 0 ? n : null;
}

/** g or mm to the chosen unit, rounded for display (kg/lb 2 decimals, cm/in 1 decimal). */
export function fromMetric(m: Measure, units: Units, v: number): number {
  const raw = m === "weight" ? (units === "metric" ? v / 1000 : v / G_PER_LB) : units === "metric" ? v / 10 : v / MM_PER_IN;
  const f = m === "weight" ? 100 : 10;
  return Math.round(raw * f) / f;
}

export const unitKey = (m: Measure, units: Units) => (m === "weight" ? (units === "metric" ? "kg" : "lb") : units === "metric" ? "cm" : "in") as "kg" | "lb" | "cm" | "in";

const BOUNDS: Record<Measure, [number, number]> = { weight: [300, 40000], length: [200, 1500], head: [200, 700] }; // g / mm, wide on purpose: only catches typos

/** True for a value no baby or toddler plausibly has (65 kg for 6.5). The parent may still keep it. */
export const likelyTypo = (m: Measure, metric: number) => metric < BOUNDS[m][0] || metric > BOUNDS[m][1];

export const defaultUnits = (region: string | null | undefined): Units => (region === "US" ? "imperial" : "metric");

export type ChartPoint = { x: number; y: number; date: string; value: number };

/** Plots the baby's own values over time into a w x h box with `pad` margin. Rows may come in any order. One point sits in the middle. */
export function chartPoints(rows: Growth[], m: Measure, units: Units, w: number, h: number, pad: number) {
  const pts = [...rows]
    .reverse() // list is newest first: same-day points then run oldest to newest
    .filter((r) => valueOf(r, m) !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => ({ date: r.date, value: fromMetric(m, units, valueOf(r, m)!) }));
  if (!pts.length) return { points: [] as ChartPoint[], min: 0, max: 0 };
  const min = Math.min(...pts.map((p) => p.value));
  const max = Math.max(...pts.map((p) => p.value));
  const span = daysBetween(pts[0].date, pts[pts.length - 1].date);
  const n = pts.length;
  const iw = w - 2 * pad;
  const ih = h - 2 * pad;
  const points = pts.map((p, i) => ({
    ...p,
    x: pad + (span === 0 ? (n === 1 ? iw / 2 : (i / (n - 1)) * iw) : (daysBetween(pts[0].date, p.date) / span) * iw), // one day only: spread by order
    y: pad + (max === min ? ih / 2 : (1 - (p.value - min) / (max - min)) * ih),
  }));
  return { points, min, max };
}
