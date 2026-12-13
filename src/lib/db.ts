import type { SQLiteDatabase } from "expo-sqlite";
import { migrateDb } from "./schema.ts";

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

type TxDb = {
  runAsync(sql: string, ...params: (string | null)[]): Promise<unknown>;
  getAllAsync<T>(sql: string): Promise<T[]>;
  withTransactionAsync(fn: () => Promise<void>): Promise<void>;
};

export async function getDoneVaccineIds(db: TxDb): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ schedule_item_id: string }>("SELECT schedule_item_id FROM vaccine_record");
  return new Set(rows.map((r) => r.schedule_item_id));
}

export async function logVaccinesDone(
  db: TxDb,
  items: { id: string; name: string }[],
  date: string,
  note: string | null,
  id: string,
) {
  if (items.length === 0) return; // never write an empty vaccine entry
  const entryNote = items.map((i) => i.name).join(", ") + (note ? `\n${note}` : "");
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "INSERT INTO entry (id, date, category, note, created_at) VALUES (?, ?, 'vaccine', ?, ?)",
      id, date, entryNote, new Date().toISOString(),
    );
    for (const i of items)
      await db.runAsync(
        "INSERT OR REPLACE INTO vaccine_record (schedule_item_id, done_date, entry_id, note) VALUES (?, ?, ?, ?)",
        i.id, date, id, note,
      );
  });
}
