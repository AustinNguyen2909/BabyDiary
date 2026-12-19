// Read-only facts for the doctor screen. Oldest first, like a timeline. Nothing is interpreted.
import { addDays } from "./book.ts";
import type { Food } from "./food.ts";
import type { Growth } from "./growth.ts";
import type { HealthItem } from "./health.ts";

export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];

/** Last `days` days including today: from = today - days + 1, both ends inclusive. */
export const periodOf = (today: string, days: number) => ({ from: addDays(today, 1 - days), to: today });

export type VaccineDone = { schedule_item_id: string; done_date: string; note: string | null };
export type Summary = { health: HealthItem[]; growth: Growth[]; foods: Food[]; vaccines: VaccineDone[] };

type P = (string | number | null)[];
type Db = { getAllAsync<T>(sql: string, ...params: P): Promise<T[]> };

export async function loadSummary(db: Db, babyId: string, from: string, to: string): Promise<Summary> {
  const health = await db.getAllAsync<HealthItem>("SELECT * FROM health_log WHERE baby_id = ? AND at >= ? AND at < ? ORDER BY at, rowid", babyId, `${from}T00:00`, `${to}T24:00`);
  const growth = await db.getAllAsync<Growth>("SELECT * FROM growth WHERE baby_id = ? AND date BETWEEN ? AND ? ORDER BY date, rowid", babyId, from, to);
  const foods = (
    await db.getAllAsync<Omit<Food, "reaction"> & { reaction: number }>("SELECT * FROM food WHERE baby_id = ? AND reaction = 1 AND first_date BETWEEN ? AND ? ORDER BY first_date, rowid", babyId, from, to)
  ).map((f) => ({ ...f, reaction: true }));
  const vaccines = await db.getAllAsync<VaccineDone>("SELECT schedule_item_id, done_date, note FROM vaccine_record WHERE baby_id = ? AND done_date BETWEEN ? AND ? ORDER BY done_date, rowid", babyId, from, to);
  return { health, growth, foods, vaccines };
}
