import type { IconName } from "../components/ui.tsx";

// Health log: stores and lists what the parent typed. Never interprets it (no thresholds, colors or advice).
export const HEALTH_KINDS = ["temperature", "symptom", "medicine", "visit"] as const;
export type HealthKind = (typeof HEALTH_KINDS)[number];
export const KIND_ICON: Record<HealthKind, IconName> = { temperature: "thermometer", symptom: "note", medicine: "pill", visit: "health" };

export type HealthItem = { id: string; baby_id: string; at: string; kind: HealthKind; temp_c: number | null; text: string | null; note: string | null };

type P = (string | number | null)[];
type Db = {
  runAsync(sql: string, ...params: P): Promise<unknown>;
  getAllAsync<T>(sql: string, ...params: P): Promise<T[]>;
  getFirstAsync<T>(sql: string, ...params: P): Promise<T | null>;
};

export const addHealth = (db: Db, h: HealthItem) =>
  db.runAsync("INSERT INTO health_log (id, baby_id, at, kind, temp_c, text, note) VALUES (?, ?, ?, ?, ?, ?, ?)", h.id, h.baby_id, h.at, h.kind, h.temp_c, h.text, h.note);

export const updateHealth = (db: Db, h: HealthItem) =>
  db.runAsync("UPDATE health_log SET at = ?, temp_c = ?, text = ?, note = ? WHERE id = ? AND baby_id = ?", h.at, h.temp_c, h.text, h.note, h.id, h.baby_id);

export const deleteHealth = (db: Db, id: string) => db.runAsync("DELETE FROM health_log WHERE id = ?", id);

export const getHealth = (db: Db, id: string) => db.getFirstAsync<HealthItem>("SELECT * FROM health_log WHERE id = ?", id);

/** Newest first; same minute: newest added first (rowid). */
export const listHealth = (db: Db, babyId: string) =>
  db.getAllAsync<HealthItem>("SELECT * FROM health_log WHERE baby_id = ? ORDER BY at DESC, rowid DESC", babyId);

export const listHealthDay = (db: Db, babyId: string, date: string) =>
  db.getAllAsync<HealthItem>("SELECT * FROM health_log WHERE baby_id = ? AND at >= ? AND at < ? ORDER BY at DESC, rowid DESC", babyId, `${date}T00:00`, `${date}T24:00`);

export const countHealthDay = (db: Db, babyId: string, date: string) =>
  db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM health_log WHERE baby_id = ? AND at >= ? AND at < ?", babyId, `${date}T00:00`, `${date}T24:00`).then((r) => r?.n ?? 0);

const p2 = (n: number) => String(n).padStart(2, "0");

/** Local date-time as "YYYY-MM-DDTHH:mm". */
export const atOf = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;

export const dateOfAt = (at: string) => {
  const [y, mo, d, h, mi] = at.split(/[-T:]/).map(Number);
  return new Date(y, mo - 1, d, h, mi);
};

/** Parses "37,5" or "37.5". Null when it is not a plain number. */
export function parseTemp(s: string): number | null {
  const v = s.trim().replace(",", ".");
  return /^\d{1,3}(\.\d{1,2})?$/.test(v) ? Number(v) : null;
}

/** Only catches typos; says nothing about the baby. */
export const plausibleTemp = (c: number) => c >= 30 && c <= 45;

/** Groups a newest-first list by calendar day, keeping order. */
export function groupByDay(items: HealthItem[]): { date: string; items: HealthItem[] }[] {
  const out: { date: string; items: HealthItem[] }[] = [];
  for (const i of items) {
    const date = i.at.slice(0, 10);
    if (out.at(-1)?.date === date) out.at(-1)!.items.push(i);
    else out.push({ date, items: [i] });
  }
  return out;
}
