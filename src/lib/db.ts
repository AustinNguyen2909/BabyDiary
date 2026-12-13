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
  runAsync(sql: string, ...params: (string | number | null)[]): Promise<unknown>;
  getAllAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T | null>;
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

export type Category = "diary" | "milestone" | "vaccine" | "health";
export type Entry = {
  id: string;
  date: string; // YYYY-MM-DD
  category: Category;
  note: string | null;
  milestone_tag: string | null;
  created_at: string;
  photos: string[]; // file names, display order
  audio: { file_name: string; duration_ms: number } | null;
};

/** Files no longer referenced; they live in different folders, so they are kept apart. Delete them after the DB write resolves. */
export type RemovedFiles = { photos: string[]; audio: string[] };

type EntryRow = Omit<Entry, "photos" | "audio">;

async function withMedia(db: TxDb, r: EntryRow | null): Promise<Entry | null> {
  if (!r) return null;
  const p = await db.getAllAsync<{ file_name: string }>(
    "SELECT file_name FROM photo WHERE entry_id = ? ORDER BY position",
    r.id,
  );
  const a = await db.getFirstAsync<{ file_name: string; duration_ms: number }>(
    "SELECT file_name, duration_ms FROM audio WHERE entry_id = ?",
    r.id,
  );
  return { ...r, photos: p.map((x) => x.file_name), audio: a };
}

export const getEntry = (db: TxDb, id: string) =>
  db.getFirstAsync<EntryRow>("SELECT * FROM entry WHERE id = ?", id).then((r) => withMedia(db, r));

export const latestEntry = (db: TxDb) =>
  db
    .getFirstAsync<EntryRow>("SELECT * FROM entry ORDER BY date DESC, created_at DESC LIMIT 1")
    .then((r) => withMedia(db, r));

/** Upserts the entry and replaces its photos and audio. photoIds: one row id per photo; audioId: row id for e.audio. Returns removed file names; delete those files after this resolves. */
export async function saveEntry(
  db: TxDb,
  e: Omit<Entry, "created_at">,
  photoIds: string[],
  audioId?: string,
): Promise<RemovedFiles> {
  if (photoIds.length !== e.photos.length) throw new Error("photoIds must match photos");
  if (e.audio && !audioId) throw new Error("audioId required with audio");
  const removed: RemovedFiles = { photos: [], audio: [] };
  await db.withTransactionAsync(async () => {
    const old = await db.getAllAsync<{ file_name: string }>(
      "SELECT file_name FROM photo WHERE entry_id = ?",
      e.id,
    );
    removed.photos = old.map((p) => p.file_name).filter((f) => !e.photos.includes(f));
    const oldAudio = await db.getFirstAsync<{ file_name: string }>("SELECT file_name FROM audio WHERE entry_id = ?", e.id);
    if (oldAudio && oldAudio.file_name !== e.audio?.file_name) removed.audio.push(oldAudio.file_name);
    await db.runAsync(
      `INSERT INTO entry (id, date, category, note, milestone_tag, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET date = excluded.date, category = excluded.category,
         note = excluded.note, milestone_tag = excluded.milestone_tag`,
      e.id, e.date, e.category, e.note, e.milestone_tag, new Date().toISOString(),
    );
    await db.runAsync("DELETE FROM photo WHERE entry_id = ?", e.id);
    for (let i = 0; i < e.photos.length; i++)
      await db.runAsync(
        "INSERT INTO photo (id, entry_id, file_name, position) VALUES (?, ?, ?, ?)",
        photoIds[i], e.id, e.photos[i], i,
      );
    await db.runAsync("DELETE FROM audio WHERE entry_id = ?", e.id);
    if (e.audio)
      await db.runAsync(
        "INSERT INTO audio (id, entry_id, file_name, duration_ms) VALUES (?, ?, ?, ?)",
        audioId!, e.id, e.audio.file_name, e.audio.duration_ms,
      );
  });
  return removed;
}

/** Returns the photo and audio file names; delete the files only after this resolves. */
export async function deleteEntry(db: TxDb, id: string): Promise<RemovedFiles> {
  const files: RemovedFiles = { photos: [], audio: [] };
  await db.withTransactionAsync(async () => {
    const p = await db.getAllAsync<{ file_name: string }>("SELECT file_name FROM photo WHERE entry_id = ?", id);
    files.photos = p.map((x) => x.file_name);
    const a = await db.getAllAsync<{ file_name: string }>("SELECT file_name FROM audio WHERE entry_id = ?", id);
    files.audio = a.map((x) => x.file_name);
    await db.runAsync("DELETE FROM entry WHERE id = ?", id);
  });
  return files;
}

export type DaySummary = { date: string; count: number; photo: string | null; hasAudio: boolean };

/** One row per day with entries in [fromISO, toISO]; photo = first by entry created_at, then position. */
export const monthSummary = (db: TxDb, fromISO: string, toISO: string) =>
  db
    .getAllAsync<{ date: string; count: number; photo: string | null; has_audio: number }>(
      `SELECT e.date AS date, COUNT(*) AS count,
         (SELECT p.file_name FROM photo p JOIN entry e2 ON e2.id = p.entry_id WHERE e2.date = e.date
          ORDER BY e2.created_at, p.position LIMIT 1) AS photo,
         MAX(EXISTS (SELECT 1 FROM audio a WHERE a.entry_id = e.id)) AS has_audio
       FROM entry e WHERE e.date BETWEEN ? AND ? GROUP BY e.date ORDER BY e.date`,
      fromISO, toISO,
    )
    .then((rows) => rows.map((r) => ({ date: r.date, count: r.count, photo: r.photo, hasAudio: !!r.has_audio })));
