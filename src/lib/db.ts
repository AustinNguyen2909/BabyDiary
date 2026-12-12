import type { SQLiteDatabase } from "expo-sqlite";
import { migrateDb } from "./schema";

export const DB_NAME = "babydiary.db";

export async function initDb(db: SQLiteDatabase) {
  await migrateDb(db);
}

export type Baby = {
  name: string;
  birth_date: string; // YYYY-MM-DD
  due_date: string | null;
  country: string;
  show_leaps: boolean;
};

type BabyRow = Omit<Baby, "show_leaps"> & { show_leaps: number };

export async function getBaby(db: SQLiteDatabase): Promise<Baby | null> {
  const r = await db.getFirstAsync<BabyRow>(
    "SELECT name, birth_date, due_date, country, show_leaps FROM baby WHERE id = 1",
  );
  return r && { ...r, show_leaps: r.show_leaps === 1 };
}

export async function saveBaby(db: SQLiteDatabase, b: Baby) {
  await db.runAsync(
    "INSERT OR REPLACE INTO baby (id, name, birth_date, due_date, country, show_leaps) VALUES (1, ?, ?, ?, ?, ?)",
    b.name,
    b.birth_date,
    b.due_date,
    b.country,
    b.show_leaps ? 1 : 0,
  );
}
